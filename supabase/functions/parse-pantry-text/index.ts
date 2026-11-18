// ============================================================================
// supabase/functions/parse-pantry-text/index.ts
//
// Recebe um texto livre digitado pelo usuário (ex.: colado de uma lista de
// compras, ou escrito à mão: "2kg de arroz, 1 dúzia de ovos, umas 3
// cenouras") e devolve os itens já separados e categorizados.
//
// Só texto — sem imagem — por isso mais barato e rápido que a
// "analyze-pantry-photo", no mesmo espírito da "reanalyze-item".
// ============================================================================

import { GoogleGenAI, Type } from "npm:@google/genai";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const CATEGORY_ENUM = [
  "vegetais",
  "frutas",
  "cereais_e_graos",
  "carnes_e_ovos",
  "laticinios",
  "condimentos_e_temperos",
  "bebidas",
  "outros",
];

const pantryItemSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    quantity_description: { type: Type.STRING },
    category: { type: Type.STRING, enum: CATEGORY_ENUM },
    estimated_shelf_life_days: { type: Type.INTEGER },
    // Mesmo conceito das outras funções: sinaliza um trecho do texto que
    // não corresponde a um alimento reconhecível, em vez de inventar algo.
    recognized: { type: Type.BOOLEAN },
    unrecognized_reason: { type: Type.STRING },
  },
  required: ["name", "quantity_description", "recognized"],
};

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    items: { type: Type.ARRAY, items: pantryItemSchema },
  },
  required: ["items"],
};

const SYSTEM_INSTRUCTION = `
Você é o motor de interpretação de listas de despensa do aplicativo
Nutria. Você recebe um texto livre, digitado por um usuário, descrevendo
os alimentos que ele tem em casa (pode vir em qualquer formato: lista com
vírgulas, uma linha por item, texto corrido, com ou sem quantidades).

Regras:
1. Separe o texto em itens individuais, um alimento por entrada.
2. Se o usuário não informar quantidade para um item, use
   "quantity_description": "quantidade não informada" em vez de inventar
   um número.
3. category deve ser exatamente um dos valores permitidos pelo schema.
4. estimated_shelf_life_days é a validade TÍPICA daquele tipo de alimento
   guardado normalmente (ex.: alface ~5 dias, arroz cru ~365 dias) — só
   preencha quando "recognized" for true.
5. Use "recognized": false apenas quando um trecho do texto claramente não
   descrever um alimento (ex.: erro de digitação sem sentido, item não
   alimentar). Nesse caso, preencha "unrecognized_reason" e não preencha
   category nem estimated_shelf_life_days para esse item.
6. Alimentos em outro idioma (ex.: "oatmeal", "quinoa") devem ser
   reconhecidos normalmente; mantenha o nome original quando não houver
   tradução natural e comum em português.
7. Todos os campos de texto (exceto quando indicado) devem estar em
   português do Brasil.
`.trim();

// ----------------------------------------------------------------------------
// LIMITE DIÁRIO DE USO (controle de custo)
// Cada chamada consome 1 da cota do dia da pessoa, guardada no banco (tabela
// ai_usage, função consume_ai_quota — migration 20260821000000). Passou do
// limite, a função responde 429 e NÃO chama a IA. Para mudar o limite,
// altere DAILY_LIMIT abaixo e publique a função de novo.
// ----------------------------------------------------------------------------
const FUNCTION_NAME = "parse-pantry-text";
const DAILY_LIMIT = 30;

// Devolve null se pode seguir, ou um Response de erro (429/503) se não pode.
async function enforceQuota(
  // deno-lint-ignore no-explicit-any
  supabaseClient: any,
  headers: Record<string, string>,
): Promise<Response | null> {
  const { data, error } = await supabaseClient.rpc("consume_ai_quota", {
    p_function: FUNCTION_NAME,
    p_limit: DAILY_LIMIT,
  });
  if (error) {
    console.error("Erro ao verificar a cota de uso:", error);
    return new Response(
      JSON.stringify({ error: "Não foi possível verificar o limite de uso agora. Tente novamente em instantes." }),
      { status: 503, headers },
    );
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) {
    return new Response(
      JSON.stringify({ error: "Você atingiu o limite de 30 adições de alimentos por dia. Volte amanhã!" }),
      { status: 429, headers },
    );
  }
  return null;
}

// ----------------------------------------------------------------------------
// ROBUSTEZ DA CHAMADA AO GEMINI
//
// 1) MODELO CONFIGURÁVEL: por padrão usa "gemini-2.5-flash-lite". Se o Google
//    aposentar esse modelo, NÃO é preciso mexer no código: basta rodar
//      npx supabase secrets set GEMINI_MODEL=nome-do-novo-modelo
//    (o valor novo vale já na próxima chamada, sem publicar a função de novo).
// 2) NOVAS TENTATIVAS: se o Gemini responder "ocupado" (429) ou "instável"
//    (503), a função espera um pouco e tenta de novo (até 2 vezes).
// 3) ERROS CLAROS: cada tipo de falha vira uma mensagem amigável + um "code"
//    (ai_busy, ai_key, ai_model, ai_unavailable, ai_format, ai_error) e um
//    "detail" técnico. O app mostra a mensagem à pessoa e, em desenvolvimento
//    (Expo Go), também o detalhe — assim dá para saber o motivo real.
// ----------------------------------------------------------------------------
const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash-lite";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryable(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  const text = String((error as Error)?.message ?? error).toLowerCase();
  return status === 429 || status === 503 || text.includes("unavailable") || text.includes("overloaded");
}

// deno-lint-ignore no-explicit-any
async function generateWithRetry(ai: any, params: any) {
  const MAX_RETRIES = 2;
  for (let attempt = 0; ; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (error) {
      if (attempt >= MAX_RETRIES || !isRetryable(error)) throw error;
      await sleep(1500 * (attempt + 1)); // espera 1,5 s e depois 3 s
    }
  }
}

// Transforma qualquer erro numa resposta HTTP com mensagem amigável.
function errorResponseFrom(
  error: unknown,
  fallbackMessage: string,
  headers: Record<string, string>,
): Response {
  const raw = String((error as Error)?.message ?? error);
  const status = (error as { status?: number })?.status;
  const text = raw.toLowerCase();

  let http = 500;
  let code = "ai_error";
  let message = fallbackMessage;

  if (status === 429 || text.includes("resource_exhausted") || text.includes("quota") || text.includes("rate limit")) {
    http = 429; code = "ai_busy";
    message = "A IA está com muitas solicitações no momento. Aguarde alguns segundos e tente de novo.";
  } else if (status === 401 || status === 403 || text.includes("api key") || text.includes("permission_denied")) {
    http = 502; code = "ai_key";
    message = "Não foi possível autenticar com o serviço de IA. A equipe precisa verificar a chave configurada.";
  } else if (status === 404 || text.includes("is not found") || text.includes("no longer available") || text.includes("not supported")) {
    http = 502; code = "ai_model";
    message = "O modelo de IA configurado não está disponível. A equipe precisa atualizar o modelo.";
  } else if (status === 503 || text.includes("unavailable") || text.includes("overloaded")) {
    http = 503; code = "ai_unavailable";
    message = "O serviço de IA está instável agora. Tente novamente em instantes.";
  } else if (error instanceof SyntaxError) {
    http = 502; code = "ai_format";
    message = "A IA devolveu uma resposta em formato inesperado. Tente novamente.";
  }

  return new Response(
    JSON.stringify({ error: message, code, detail: raw.slice(0, 300) }),
    { status: http, headers },
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Requisição sem token de autenticação." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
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
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Limite diário de uso (veja enforceQuota no topo do arquivo).
    const quotaError = await enforceQuota(supabaseClient, { ...corsHeaders, "Content-Type": "application/json" });
    if (quotaError) return quotaError;

    // "source" é opcional: o formulário manual do app manda "manual" (a pessoa
    // digitou nome + quantidade); o campo de texto livre manda "texto" (padrão).
    // Qualquer outro valor é ignorado e vira "texto".
    const { text, source: sourceParam } = await req.json();
    const source = sourceParam === "manual" ? "manual" : "texto";
    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Envie 'text' com a lista de alimentos." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const ai = new GoogleGenAI({ apiKey: Deno.env.get("GEMINI_API_KEY")! });

    const response = await generateWithRetry(ai, {
      model: MODEL,
      contents: [{ role: "user", parts: [{ text }] }],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });

    const result = JSON.parse(response.text ?? '{"items":[]}');

    // Só salvamos no banco os itens que a IA conseguiu reconhecer — os
    // "recognized: false" voltam para o app apenas como aviso, sem virar
    // linha na tabela (evitaria poluir a despensa do usuário com lixo).
    const recognizedItems = result.items.filter((i: { recognized: boolean }) => i.recognized);
    const unrecognizedItems = result.items.filter((i: { recognized: boolean }) => !i.recognized);

    let insertedItems = [];
    if (recognizedItems.length > 0) {
      const rowsToInsert = recognizedItems.map((item: {
        name: string;
        quantity_description: string;
        category: string;
        estimated_shelf_life_days: number;
      }) => ({
        user_id: userData.user.id,
        name: item.name,
        quantity_description: item.quantity_description,
        category: item.category,
        estimated_shelf_life_days: item.estimated_shelf_life_days,
        source,
      }));

      const { data: inserted, error: insertError } = await supabaseClient
        .from("pantry_items")
        .insert(rowsToInsert)
        .select();

      if (!insertError) insertedItems = inserted;
      else console.error("Erro ao salvar itens da despensa:", insertError);
    }

    return new Response(
      JSON.stringify({ items: insertedItems, unrecognized: unrecognizedItems }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Erro em parse-pantry-text:", error);
    return errorResponseFrom(error, "Falha ao interpretar a lista de alimentos.", { ...corsHeaders, "Content-Type": "application/json" });
  }
});