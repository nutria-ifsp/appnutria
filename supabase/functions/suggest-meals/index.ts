// ============================================================================
// supabase/functions/suggest-meals/index.ts
//
// Gera as sugestões de UMA refeição do dia por chamada (3 receitas: despensa,
// rápido e capricho), considerando o objetivo da pessoa, suas restrições
// alimentares (dietas e alergias) e os itens da despensa (pantry_items).
//
// MUDANÇA desta versão: antes, uma única chamada gerava as 15 receitas (5
// refeições x 3), o que demorava mais de um minuto e podia estourar o tempo
// limite. Agora o app chama esta função uma vez por refeição (5 chamadas, em
// paralelo) e mostra cada seção assim que ela fica pronta. Cada resposta é
// menor, mais rápida e, se uma falhar, só ela precisa ser refeita.
//
// COMO CHAMAR (a partir do app):
//   supabase.functions.invoke('suggest-meals', { body: { meal_time: 'almoco' } })
// meal_time: 'cafe_da_manha' | 'almoco' | 'lanche_da_tarde' | 'jantar' | 'lanche_da_noite'
//
// REGRA DO LANCHE DA NOITE: só se aplica a quem quer GANHAR MASSA (uma refeição
// extra ajuda no superávit calórico). Para os outros objetivos, a função responde
// "applicable: false" direto, SEM chamar a IA e sem gastar cota.
// ============================================================================

import { GoogleGenAI, Type } from "npm:@google/genai";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

// ----------------------------------------------------------------------------
// Refeições aceitas e como a IA deve pensar cada uma.
// ----------------------------------------------------------------------------
const MEAL_INFO: Record<string, { label: string; hint: string }> = {
  cafe_da_manha: {
    label: "café da manhã",
    hint: "refeição leve a moderada para começar o dia (ex.: ovos, pães, frutas, iogurte, tapioca, aveia).",
  },
  almoco: {
    label: "almoço",
    hint: "refeição principal do dia, completa e equilibrada (ex.: arroz, feijão, proteína, legumes e salada).",
  },
  lanche_da_tarde: {
    label: "lanche da tarde",
    hint: "lanche prático entre o almoço e o jantar (ex.: frutas, sanduíches, vitaminas, iogurte).",
  },
  jantar: {
    label: "jantar",
    hint: "refeição de fim de dia, mais leve que o almoço (ex.: sopas, omeletes, saladas com proteína, legumes salteados).",
  },
  lanche_da_noite: {
    label: "lanche da noite",
    hint: "lanche leve antes de dormir, rico em proteína e fácil de digerir (ex.: iogurte, queijo cottage, ovos, banana com aveia).",
  },
};

// ----------------------------------------------------------------------------
// LIMITE DIÁRIO DE USO (controle de custo)
// Cada chamada que usa a IA consome 1 da cota do dia da pessoa (tabela ai_usage,
// função consume_ai_quota — migration 20260821000000). Como o app chama esta
// função 5 vezes por geração, 30 por dia equivalem a 6 gerações completas.
// ----------------------------------------------------------------------------
const FUNCTION_NAME = "suggest-meals";
const DAILY_LIMIT = 30;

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
      JSON.stringify({ error: "Não foi possível verificar o limite de uso agora. Tente novamente em instantes." }),
      { status: 503, headers: jsonHeaders },
    );
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) {
    return new Response(
      JSON.stringify({ error: "Você atingiu o limite diário de sugestões de refeição. Volte amanhã!" }),
      { status: 429, headers: jsonHeaders },
    );
  }
  return null;
}

// ----------------------------------------------------------------------------
// Formato da resposta (schema): a IA é obrigada a seguir esta "planta".
// ----------------------------------------------------------------------------
const ingredientSchema = {
  type: Type.OBJECT,
  properties: {
    quantity_and_unit: { type: Type.STRING }, // ex.: "2 xícaras", "3 colheres de sopa"
    name: { type: Type.STRING },
    // true = a pessoa já tem esse ingrediente na despensa cadastrada.
    available_in_pantry: { type: Type.BOOLEAN },
  },
  required: ["quantity_and_unit", "name", "available_in_pantry"],
};

const recipeSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    prep_time_minutes: { type: Type.INTEGER },
    difficulty: { type: Type.STRING, enum: ["facil", "media", "dificil"] },
    servings: { type: Type.INTEGER },
    ingredients: { type: Type.ARRAY, items: ingredientSchema },
    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
    chef_tips: { type: Type.ARRAY, items: { type: Type.STRING } },
    // Frase curta do prato, usada pelo app para buscar a foto no banco de
    // imagens (função recipe-image). Não é usada pelo Gemini para gerar imagem.
    image_search_query: { type: Type.STRING },
  },
  required: ["title", "prep_time_minutes", "difficulty", "servings", "ingredients", "steps", "chef_tips"],
};

const suggestionSchema = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING, enum: ["despensa", "rapido", "capricho"] },
    type_label: { type: Type.STRING }, // "Com base na sua despensa" | "Fácil e rápido" | "No capricho"
    // false só pode acontecer no tipo "despensa" (quando não dá para montar uma
    // receita razoável só com a lista).
    active: { type: Type.BOOLEAN },
    inactive_reason: { type: Type.STRING }, // preenchido só quando active = false
    recipe: recipeSchema, // omitido quando active = false
  },
  required: ["type", "type_label", "active"],
};

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    pantry_status: {
      type: Type.STRING,
      enum: ["vazia", "insuficiente", "itens_invalidos", "inadequada_para_objetivo", "ok"],
    },
    pantry_status_note: { type: Type.STRING },
    suggestions: { type: Type.ARRAY, items: suggestionSchema }, // sempre 3, nesta ordem
  },
  required: ["pantry_status", "suggestions"],
};

function buildSystemInstruction(goalLabel: string, restrictionsText: string, mealLabel: string, mealHint: string) {
  return `
Você é o motor de sugestões de refeições do aplicativo Nutria. Gere 3
sugestões de receitas para a refeição: ${mealLabel} — ${mealHint}

O objetivo alimentar do usuário é: ${goalLabel}. Toda sugestão deve ser
coerente com esse objetivo (ex.: mais proteína e leve superávit calórico
para ganho de massa; déficit calórico moderado e saciedade para
emagrecimento; equilíbrio para manutenção).

As três sugestões, sempre nesta ordem:
1. type "despensa" (type_label "Com base na sua despensa"): use
   SOMENTE ingredientes da lista de despensa fornecida (pode indicar 1-2
   itens extras pequenos e comuns, como sal ou óleo, presumindo que a
   pessoa sempre tem em casa). Se não for possível montar nenhuma receita
   razoável só com a despensa informada, marque "active": false e explique
   o motivo em "inactive_reason" (ex.: "despensa vazia", "poucos itens
   cadastrados", "itens não formam uma refeição coerente"). Não invente
   receita quando active for false — omita o campo "recipe" nesse caso.
2. type "rapido" (type_label "Fácil e rápido"): preparo simples e rápido
   (até ~20 minutos), priorizando também usar itens da despensa quando
   possível, mas sem a obrigação de usar só ela.
3. type "capricho" (type_label "No capricho"): preparo mais elaborado,
   para quando o usuário tiver tempo extra — pode usar qualquer
   ingrediente, sem depender da despensa.

Regras gerais:
1. Receitas devem ser simples, de ingredientes baratos e comuns no Brasil,
   e realistas para o dia a dia (evite ingredientes exóticos ou
   equipamentos incomuns).
2. Em "ingredients", marque "available_in_pantry": true APENAS para
   ingredientes que estão literalmente na lista de despensa fornecida;
   todo o resto deve vir como false.
3. "image_search_query" deve ser uma frase curta e descritiva do prato,
   em português (ex.: "tapioca recheada com queijo e tomate"). Não tente
   descrever uma URL nem inventar que a imagem já existe.
4. pantry_status deve refletir a lista de despensa fornecida: "vazia"
   (lista sem nenhum item), "insuficiente" (poucos itens para formar
   refeições), "itens_invalidos" (itens que não parecem alimentos de
   verdade), "inadequada_para_objetivo" (ex.: sem nenhuma fonte de proteína
   para quem quer ganhar massa), ou "ok". Em "pantry_status_note", explique
   brevemente o motivo em português.
5. RESTRIÇÕES ALIMENTARES DO USUÁRIO (obrigatórias): ${restrictionsText}
   Nenhuma receita pode conter ingrediente que viole uma dieta ou que
   seja uma alergia informada — isso vale também para os "itens extras"
   fora da despensa e para as dicas de substituição. Se um item da despensa
   conflitar com uma restrição, NÃO o use. Alergias são uma questão de
   segurança: em caso de dúvida sobre um ingrediente, NÃO o use.
6. Todos os campos de texto devem estar em português do Brasil.
`.trim();
}

// Chaves EXATAS gravadas em profiles.goal (veja GoalScreen.js).
const GOAL_LABELS: Record<string, string> = {
  Emagrecimento: "Emagrecimento",
  massa: "Ganho de massa muscular",
  definir: "Manutenção calórica",
};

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
    const userId = userData.user.id;

    // TODO (futuro — depende do Must #3): checagem de assinatura ativa,
    // igual às outras funções — sugestões são um recurso Premium.

    // ---- Qual refeição o app pediu? --------------------------------------
    let mealTime = "";
    try {
      const body = await req.json();
      mealTime = String(body?.meal_time ?? "");
    } catch { /* corpo inválido: tratado logo abaixo */ }

    const meal = MEAL_INFO[mealTime];
    if (!meal) {
      return new Response(
        JSON.stringify({ error: "Informe 'meal_time': cafe_da_manha, almoco, lanche_da_tarde, jantar ou lanche_da_noite." }),
        { status: 400, headers: jsonHeaders },
      );
    }

    // ---- PASSO 1: objetivo da pessoa e dietas ----------------------------
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("goal, diets")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.goal) {
      return new Response(
        JSON.stringify({ error: "Não foi possível carregar o objetivo do usuário." }),
        { status: 404, headers: jsonHeaders },
      );
    }

    // Lanche da noite só para quem quer ganhar massa. Nos outros casos
    // respondemos na hora, sem IA e sem gastar cota (veja o cabeçalho).
    if (mealTime === "lanche_da_noite" && profile.goal !== "massa") {
      return new Response(
        JSON.stringify({
          meal_time: mealTime,
          applicable: false,
          applicability_note:
            "O lanche da noite não costuma ser necessário para o seu objetivo, mas pode ser incluído se você sentir fome.",
          suggestions: [],
        }),
        { status: 200, headers: jsonHeaders },
      );
    }

    // ---- Limite diário de uso (veja enforceQuota no topo) ----------------
    const quotaError = await enforceQuota(supabaseClient);
    if (quotaError) return quotaError;

    // ---- PASSO 2: restrições alimentares ---------------------------------
    // Dietas ficam em profiles.diets; as ALERGIAS ficam numa tabela privada à
    // parte, profile_health (migration 0018). A RLS garante que só as da
    // própria pessoa são lidas.
    const { data: health } = await supabaseClient
      .from("profile_health")
      .select("allergies")
      .eq("user_id", userId)
      .maybeSingle();

    const diets: string[] = profile.diets ?? [];
    const allergies: string[] = health?.allergies ?? [];
    const restrictionsText = (diets.length === 0 && allergies.length === 0)
      ? "nenhuma informada."
      : `dietas: ${diets.join(", ") || "nenhuma"}; alergias: ${allergies.join(", ") || "nenhuma"}.`;

    // ---- PASSO 3: despensa -----------------------------------------------
    const { data: pantryItems } = await supabaseClient
      .from("pantry_items")
      .select("name, quantity_description, category")
      .eq("user_id", userId);

    const pantryDescription = (pantryItems && pantryItems.length > 0)
      ? pantryItems.map((i) => `- ${i.quantity_description} de ${i.name} (${i.category})`).join("\n")
      : "(lista de despensa vazia — o usuário ainda não cadastrou nenhum item)";

    // ---- PASSO 4: chamar o Gemini ----------------------------------------
    const ai = new GoogleGenAI({ apiKey: Deno.env.get("GEMINI_API_KEY")! });
    const goalLabel = GOAL_LABELS[profile.goal] ?? profile.goal;

    const response = await generateWithRetry(ai, {
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [{
            text: `Lista de despensa do usuário:\n${pantryDescription}\n\nGere as 3 sugestões para o ${meal.label} conforme as regras definidas.`,
          }],
        },
      ],
      config: {
        systemInstruction: buildSystemInstruction(goalLabel, restrictionsText, meal.label, meal.hint),
        // Mais alta que nas outras funções: aqui queremos variedade nas receitas.
        temperature: 0.7,
        // Teto de segurança: 3 receitas cabem folgadamente; evita respostas
        // gigantes (e caras) caso o modelo se perca.
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });

    const result = JSON.parse(response.text ?? "{}");

    // Devolvemos a seção no mesmo formato que o app espera (meal_time +
    // applicable). Não salvamos nada no banco: sugestões são geradas sob demanda.
    return new Response(
      JSON.stringify({ meal_time: mealTime, applicable: true, ...result }),
      { status: 200, headers: jsonHeaders },
    );
  } catch (error) {
    console.error("Erro em suggest-meals:", error);
    return errorResponseFrom(error, "Falha ao gerar sugestões de refeições.", jsonHeaders);
  }
});
