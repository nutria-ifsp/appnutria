// ============================================================================
// supabase/functions/recipe-image/index.ts
//
// Busca uma foto de prato no banco de imagens gratuito Pexels (pexels.com),
// a partir de uma frase como "tapioca recheada com queijo e tomate".
// NÃO usa o Gemini: é uma API de imagens separada, com limite próprio
// (plano gratuito do Pexels: 200 pedidos por hora e 20.000 por mês).
//
// COMO CONFIGURAR (uma vez):
//   1. Crie uma conta gratuita em pexels.com e gere uma chave em
//      pexels.com/api (botão "Your API Key").
//   2. Guarde a chave como segredo do Supabase (como foi feito com o Gemini):
//        npx supabase secrets set PEXELS_API_KEY=sua_chave_aqui
//   3. Publique a função:  npx supabase functions deploy recipe-image
//
// COMO CHAMAR (a partir do app):
//   supabase.functions.invoke('recipe-image', { body: { query: 'bolo de cenoura' } })
//
// RESPOSTA: { url, thumb, photographer, photographer_url, pexels_url, alt }
// ou { url: null } quando não encontra nenhuma foto.
//
// OBRIGAÇÃO DOS TERMOS DO PEXELS: onde a foto aparecer, o app deve mostrar o
// crédito ao fotógrafo e um link para o Pexels (o app já faz isso no cartão
// da receita — veja RecipeSuggestionCard.js).
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

// ----------------------------------------------------------------------------
// LIMITE DIÁRIO DE USO (proteção da cota gratuita do Pexels)
// O app só busca a foto quando a pessoa abre uma receita, e guarda o resultado
// no celular — então 60 por dia é folgado. Veja a migration 20260821000000.
// ----------------------------------------------------------------------------
const FUNCTION_NAME = "recipe-image";
const DAILY_LIMIT = 60;

async function enforceQuota(
  // deno-lint-ignore no-explicit-any
  supabaseClient: any,
): Promise<Response | null> {
  const { data, error } = await supabaseClient.rpc("consume_ai_quota", {
    p_function: FUNCTION_NAME,
    p_limit: DAILY_LIMIT,
  });
  if (error) {
    console.error("Erro ao verificar a cota de uso:", error);
    return new Response(
      JSON.stringify({ error: "Não foi possível verificar o limite de uso agora.", code: "quota_check" }),
      { status: 503, headers: jsonHeaders },
    );
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) {
    return new Response(
      JSON.stringify({ error: "Limite diário de fotos de receitas atingido.", code: "quota" }),
      { status: 429, headers: jsonHeaders },
    );
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ---- Autenticação (mesmo padrão das outras funções) ------------------
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Requisição sem token de autenticação." }),
        { status: 401, headers: jsonHeaders },
      );
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(
        JSON.stringify({ error: "Usuário não autenticado ou token inválido." }),
        { status: 401, headers: jsonHeaders },
      );
    }

    // ---- Chave do Pexels --------------------------------------------------
    const pexelsKey = Deno.env.get("PEXELS_API_KEY");
    if (!pexelsKey) {
      // Sem a chave configurada, o app simplesmente não mostra foto.
      return new Response(
        JSON.stringify({ error: "Banco de imagens não configurado.", code: "image_unavailable" }),
        { status: 503, headers: jsonHeaders },
      );
    }

    // ---- Validar o pedido -------------------------------------------------
    let query = "";
    try {
      const body = await req.json();
      query = String(body?.query ?? "").trim().slice(0, 100);
    } catch { /* corpo inválido: tratado abaixo */ }

    if (!query) {
      return new Response(
        JSON.stringify({ error: "Informe 'query' com o nome do prato." }),
        { status: 400, headers: jsonHeaders },
      );
    }

    // ---- Limite diário de uso ---------------------------------------------
    const quotaError = await enforceQuota(supabaseClient);
    if (quotaError) return quotaError;

    // ---- Buscar no Pexels ---------------------------------------------------
    // "comida" na busca ajuda a trazer fotos de prato (e não de pessoas ou
    // objetos). locale=pt-BR entende a frase em português. per_page=1: só a
    // primeira foto, a mais relevante.
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", `${query} comida`);
    url.searchParams.set("per_page", "1");
    url.searchParams.set("orientation", "landscape");
    url.searchParams.set("locale", "pt-BR");

    const pexelsResponse = await fetch(url.toString(), {
      headers: { Authorization: pexelsKey },
    });

    if (!pexelsResponse.ok) {
      console.error("Pexels respondeu erro:", pexelsResponse.status);
      return new Response(
        JSON.stringify({ error: "Não foi possível buscar a foto agora.", code: "image_error" }),
        { status: 502, headers: jsonHeaders },
      );
    }

    const result = await pexelsResponse.json();
    const photo = result?.photos?.[0];
    if (!photo) {
      return new Response(JSON.stringify({ url: null }), { status: 200, headers: jsonHeaders });
    }

    return new Response(
      JSON.stringify({
        url: photo.src?.landscape ?? photo.src?.large ?? photo.src?.medium ?? null,
        thumb: photo.src?.medium ?? null,
        photographer: photo.photographer ?? null,
        photographer_url: photo.photographer_url ?? null,
        pexels_url: photo.url ?? "https://www.pexels.com",
        alt: photo.alt ?? query,
      }),
      { status: 200, headers: jsonHeaders },
    );
  } catch (error) {
    console.error("Erro em recipe-image:", error);
    return new Response(
      JSON.stringify({ error: "Falha ao buscar a foto da receita.", code: "image_error" }),
      { status: 500, headers: jsonHeaders },
    );
  }
});
