// ============================================================================
// supabase/functions/analyze-pantry-photo/index.ts
//
// Recebe uma foto da geladeira/despensa do usuário e identifica quais
// alimentos aparecem e uma estimativa de quantidade — SEM calcular
// informação nutricional (isso só faz sentido para refeições prontas,
// não para itens crus guardados na despensa).
//
// Mesmo padrão de autenticação e CORS das funções anteriores.
// ============================================================================

import { GoogleGenAI, Type } from "npm:@google/genai";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Lista fechada de categorias — usar um "enum" aqui (em vez de deixar o
// Gemini inventar o texto livremente) evita ter "Vegetais", "vegetal" e
// "Legumes e verduras" todos representando a mesma coisa no banco.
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
    quantity_description: { type: Type.STRING }, // ex.: "500g", "3 unidades", "meio pote"
    category: { type: Type.STRING, enum: CATEGORY_ENUM },
    // Estimativa de validade típica para ESSE tipo de alimento, em dias,
    // a partir de hoje — usada depois para calcular alertas de "item
    // parado há muito tempo" sem precisar de outra chamada de IA a cada
    // vez que a lista for exibida.
    estimated_shelf_life_days: { type: Type.INTEGER },
    confidence: { type: Type.STRING }, // "alta" | "média" | "baixa"
  },
  required: ["name", "quantity_description", "category", "estimated_shelf_life_days", "confidence"],
};

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    items: { type: Type.ARRAY, items: pantryItemSchema },
    notes: { type: Type.STRING },
  },
  required: ["items", "notes"],
};

const SYSTEM_INSTRUCTION = `
Você é o motor de identificação de despensa do aplicativo Nutria. Você
recebe UMA foto do interior de uma geladeira, armário ou despensa, e deve
listar cada alimento visível, com uma estimativa de quantidade.

Regras:
1. NÃO calcule informação nutricional aqui — essa função serve só para
   inventariar o que a pessoa tem disponível, não para analisar uma
   refeição pronta.
2. quantity_description deve ser uma estimativa visual razoável (ex.:
   "aprox. 1kg", "3 unidades", "meio pote"), nunca invente uma precisão
   que a imagem não permite confirmar.
3. category deve ser exatamente um dos valores permitidos pelo schema —
   nunca crie uma categoria nova fora da lista.
4. estimated_shelf_life_days é a validade TÍPICA daquele tipo de alimento
   quando guardado normalmente (ex.: alface ~5, arroz cru ~365, ovos ~30),
   não uma leitura de rótulo (a foto pode não mostrar isso). Use seu
   conhecimento geral de conservação de alimentos.
5. Alimentos parcialmente visíveis ou embalagens sem rótulo legível ainda
   devem ser listados com sua melhor estimativa e "confidence": "baixa" —
   não omita um item só por incerteza.
6. Todos os campos de texto devem estar em português do Brasil.
7. Em "notes", registre observações relevantes (ex.: "parte da prateleira
   de baixo não está visível na foto").
`.trim();

// ----------------------------------------------------------------------------
// LIMITE DIÁRIO DE USO (controle de custo)
// Cada chamada consome 1 da cota do dia da pessoa, guardada no banco (tabela
// ai_usage, função consume_ai_quota — migration 20260821000000). Passou do
// limite, a função responde 429 e NÃO chama a IA. Para mudar o limite,
// altere DAILY_LIMIT abaixo e publique a função de novo.
// ----------------------------------------------------------------------------
const FUNCTION_NAME = "analyze-pantry-photo";
const DAILY_LIMIT = 10;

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
      JSON.stringify({ error: "Você atingiu o limite de 10 fotos de despensa por dia. Volte amanhã!" }),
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

    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64 || !mimeType) {
      return new Response(
        JSON.stringify({ error: "Envie 'imageBase64' e 'mimeType' no corpo da requisição." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const ai = new GoogleGenAI({ apiKey: Deno.env.get("GEMINI_API_KEY")! });

    const response = await generateWithRetry(ai, {
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            { text: "Identifique os alimentos visíveis nesta foto de despensa/geladeira, com quantidade estimada." },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });

    const result = JSON.parse(response.text ?? '{"items":[],"notes":""}');

    // -------------------------------------------------------------------
    // Diferente da "analyze-meal" (que só devolve a análise para exibição
    // e deixa o usuário decidir se publica), aqui já inserimos os itens
    // direto na tabela "pantry_items" — o usuário revisa/edita DEPOIS de
    // já estarem salvos, em vez de precisar confirmar antes de salvar.
    // Isso é uma escolha de produto; se preferirem exigir confirmação
    // antes de gravar, basta remover este bloco e devolver "result.items"
    // para o app decidir quando chamar um insert separado.
    // -------------------------------------------------------------------
    const rowsToInsert = result.items.map((item: {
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
      source: "foto",
    }));

    let insertedItems = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error: insertError } = await supabaseClient
        .from("pantry_items")
        .insert(rowsToInsert)
        .select();

      if (insertError) {
        console.error("Erro ao salvar itens da despensa:", insertError);
        // Mesmo se salvar falhar, ainda devolvemos a análise da IA — o
        // usuário não perde o resultado, só precisa salvar manualmente.
      } else {
        insertedItems = inserted;
      }
    }

    return new Response(
      JSON.stringify({ items: insertedItems, notes: result.notes }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Erro em analyze-pantry-photo:", error);
    return errorResponseFrom(error, "Falha ao analisar a foto da despensa.", { ...corsHeaders, "Content-Type": "application/json" });
  }
});