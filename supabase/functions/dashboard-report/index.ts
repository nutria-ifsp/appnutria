// ============================================================================
// supabase/functions/dashboard-report/index.ts
//
// Monta os dados do dashboard de progresso do usuário. NÃO chama o Gemini:
// tudo aqui é leitura e soma de dados que já existem no banco (a IA já
// trabalhou antes, quando cada refeição foi analisada e salva).
//
// SCHEMA USADO (conferido no código do app e nas migrations):
// - profiles: goal ('Emagrecimento' | 'massa' | 'definir'), calorie_target,
//   longest_streak e timezone (fuso do usuário, ex.: 'America/Sao_Paulo').
// - streak_days (migration 0023): um registro por dia da ofensiva, com
//   kind = 'post' (postou) ou 'freeze' (dia salvo por congelamento).
// - meal_analyses (migration 20260819000001): calorias/macros por post.
// - posts: usado só para saber a data (created_at) de cada análise.
//
// CORREÇÃO desta versão: antes, os dias eram agrupados em UTC. No Brasil
// (UTC-3), um jantar às 22h cairia no "dia seguinte" e o "hoje" ficava errado
// à noite. Agora todas as datas usam o fuso salvo em profiles.timezone — o
// mesmo critério que o banco usa para calcular a ofensiva.
//
// COMO CHAMAR (a partir do app):
//   supabase.functions.invoke('dashboard-report', { body: { month: '2026-08' } })
// O campo "month" é opcional (sem ele, usa o mês atual no fuso do usuário).
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_TZ = "America/Sao_Paulo";

// ----------------------------------------------------------------------------
// Metas de macronutrientes como PORCENTAGEM das calorias totais. É um padrão
// simplificado — se no futuro o Nutria guardar metas de macro por usuário,
// troque esta função pela leitura dessas colunas.
// As chaves ("Emagrecimento", "massa", "definir") são os valores EXATOS
// gravados em profiles.goal (veja GoalScreen.js).
// ----------------------------------------------------------------------------
function macroGoalSplitByGoal(goal: string) {
  switch (goal) {
    case "massa": // Ganho de massa muscular
      return { carbs: 0.45, protein: 0.30, fat: 0.25 };
    case "Emagrecimento":
      return { carbs: 0.40, protein: 0.35, fat: 0.25 };
    case "definir": // Manutenção calórica
    default:
      return { carbs: 0.45, protein: 0.25, fat: 0.30 };
  }
}

// 1 g de carboidrato ou proteína = 4 kcal; 1 g de gordura = 9 kcal
// (constantes nutricionais padrão).
function macroGramsFromCalorieGoal(calorieGoal: number, goal: string) {
  const split = macroGoalSplitByGoal(goal);
  return {
    carbs_g: Math.round((calorieGoal * split.carbs) / 4),
    protein_g: Math.round((calorieGoal * split.protein) / 4),
    fat_g: Math.round((calorieGoal * split.fat) / 9),
  };
}

// Converte um instante (Date) na data local "AAAA-MM-DD" do fuso informado.
// O locale "en-CA" é usado só porque ele formata a data nesse padrão.
// Se o fuso for inválido, cai no fuso padrão em vez de quebrar a função.
function dateKeyInTz(date: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

// Chave "AAAA-MM-DD" de um dia do calendário (sem fuso: é só uma etiqueta).
function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function calendarKey(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

type DayTotals = {
  calories_kcal: number;
  carbs_g: number;
  protein_g: number;
  fat_g: number;
};

const EMPTY_TOTALS: DayTotals = {
  calories_kcal: 0,
  carbs_g: 0,
  protein_g: 0,
  fat_g: 0,
};

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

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

    // ---- PASSO 1: perfil (objetivo, meta calórica, recorde, fuso) --------
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("goal, calorie_target, longest_streak, timezone")
      .eq("id", userId)
      .single();

    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: "Não foi possível carregar o perfil do usuário." }),
        { status: 404, headers: jsonHeaders },
      );
    }

    const tz: string = profile.timezone || DEFAULT_TZ;
    const macroGoals = macroGramsFromCalorieGoal(profile.calorie_target ?? 0, profile.goal);

    // ---- PASSO 2: qual mês o app pediu? ----------------------------------
    // Aceita { month: "2026-08" } no corpo (POST) ou ?month=2026-08 na URL.
    let monthParam: string | null = new URL(req.url).searchParams.get("month");
    if (req.method === "POST") {
      try {
        const body = await req.json();
        if (body?.month) monthParam = String(body.month);
      } catch { /* corpo vazio: segue com o mês atual */ }
    }

    const now = new Date();
    const todayKey = dateKeyInTz(now, tz); // "hoje" no fuso do usuário
    const validMonth = monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam);
    const monthStr = validMonth ? monthParam! : todayKey.slice(0, 7);
    const [year, month] = monthStr.split("-").map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    // ---- PASSO 3: ofensiva atual (mesma função que o app usa) ------------
    // Não lemos profiles.streak direto: get_corrected_streak "acerta" a
    // contagem caso o usuário tenha perdido dias desde que abriu o app.
    const { data: correctedStreak } = await supabaseClient
      .rpc("get_corrected_streak", { p_user_id: userId });

    // ---- PASSO 4: somar calorias/macros por dia local --------------------
    // Busca as análises num intervalo UTC e agrupa pela data LOCAL de cada
    // post. O intervalo é alargado em 1 dia para cada lado justamente para
    // não perder refeições perto da meia-noite (fuso x UTC); depois
    // filtramos pela data local.
    async function totalsByLocalDay(fromUtc: Date, toUtc: Date) {
      const { data, error } = await supabaseClient
        .from("meal_analyses")
        .select("calories_kcal, carbs_g, protein_g, fat_g, posts!inner(created_at)")
        .eq("user_id", userId)
        .gte("posts.created_at", fromUtc.toISOString())
        .lt("posts.created_at", toUtc.toISOString());
      if (error) throw error;

      const map = new Map<string, DayTotals>();
      for (const row of data ?? []) {
        // O PostgREST devolve o post relacionado como objeto ou array,
        // dependendo da versão — tratamos os dois casos.
        const post = Array.isArray(row.posts) ? row.posts[0] : row.posts;
        if (!post?.created_at) continue;
        const key = dateKeyInTz(new Date(post.created_at), tz);
        const cur = map.get(key) ?? { ...EMPTY_TOTALS };
        map.set(key, {
          calories_kcal: cur.calories_kcal + Number(row.calories_kcal ?? 0),
          carbs_g: cur.carbs_g + Number(row.carbs_g ?? 0),
          protein_g: cur.protein_g + Number(row.protein_g ?? 0),
          fat_g: cur.fat_g + Number(row.fat_g ?? 0),
        });
      }
      return map;
    }

    const DAY_MS = 24 * 60 * 60 * 1000;
    const monthFrom = new Date(Date.UTC(year, month - 1, 1) - DAY_MS);
    const monthTo = new Date(Date.UTC(year, month, 1) + DAY_MS);
    const monthTotals = await totalsByLocalDay(monthFrom, monthTo);

    // "Hoje" pode estar fora do mês pedido (quando o usuário navega para
    // um mês anterior): nesse caso buscamos o dia de hoje à parte.
    let todayTotals: DayTotals;
    if (todayKey.startsWith(monthStr)) {
      todayTotals = monthTotals.get(todayKey) ?? { ...EMPTY_TOTALS };
    } else {
      const todayMap = await totalsByLocalDay(
        new Date(now.getTime() - 2 * DAY_MS),
        new Date(now.getTime() + DAY_MS),
      );
      todayTotals = todayMap.get(todayKey) ?? { ...EMPTY_TOTALS };
    }

    // ---- PASSO 5: calendário da ofensiva (tabela streak_days) ------------
    const { data: streakDays } = await supabaseClient
      .from("streak_days")
      .select("day, kind")
      .eq("user_id", userId)
      .gte("day", calendarKey(year, month, 1))
      .lte("day", calendarKey(year, month, daysInMonth));

    const kindByDay = new Map<string, string>(
      (streakDays ?? []).map((d: { day: string; kind: string }) => [d.day, d.kind] as [string, string]),
    );

    // Cada dia vira: "post" (postou), "freeze" (salvo por congelamento) ou
    // "missed" (sem registro). O StreakPanel do app já mostra esse
    // calendário; mantemos aqui para quem quiser reutilizar.
    const streakCalendar: Record<string, "post" | "freeze" | "missed"> = {};
    // ---- PASSO 6: série do gráfico mensal (um ponto por dia) -------------
    const monthlyTrend: Array<DayTotals & { date: string }> = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const key = calendarKey(year, month, day);
      const kind = kindByDay.get(key);
      streakCalendar[key] = kind === "post" || kind === "freeze" ? kind : "missed";
      // Dias sem refeição analisada entram com zero, para o gráfico não
      // "pular" datas.
      monthlyTrend.push({ date: key, ...(monthTotals.get(key) ?? EMPTY_TOTALS) });
    }

    // ---- PASSO 7: resposta ------------------------------------------------
    return new Response(
      JSON.stringify({
        month: monthStr,
        timezone: tz,
        current_streak: correctedStreak ?? 0,
        longest_streak: profile.longest_streak ?? 0,
        today: {
          date: todayKey,
          consumed: todayTotals,
          goal: { calories_kcal: profile.calorie_target ?? 0, ...macroGoals },
        },
        streak_calendar: streakCalendar,
        monthly_trend: monthlyTrend,
      }),
      { status: 200, headers: jsonHeaders },
    );
  } catch (error) {
    console.error("Erro em dashboard-report:", error);
    return new Response(
      JSON.stringify({ error: "Falha ao montar o relatório do dashboard." }),
      { status: 500, headers: jsonHeaders },
    );
  }
});
