// supabase/functions/send-push-notification/index.ts
//
// Disparada pelos webhooks de banco (ver migrations/0001_push_notifications_setup.sql)
// a cada INSERT em likes, comment_likes, comments, follows, group_messages ou posts
// (posts só interessa para menções na legenda).
//
// Para cada destinatário:
//   1. respeita as preferências de notificação (notification_prefs) — tipo
//      desligado não gera nada, nem push nem item na lista;
//   2. grava a notificação na tabela notifications (tela de notificações do app),
//      mesmo que a pessoa não tenha push_token;
//   3. se houver push_token, envia o push via Expo Push API.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

type NotificationType = "like" | "comment_like" | "comment" | "reply" | "mention" | "follow" | "group_message" | "goal_completed" | "reaction" | "recipe_made" | "streak_milestone" | "cheer";

// Texto do push por reação ("reagiu com 💪 ao seu post")
const REACTION_LABELS: Record<string, string> = {
  boa_escolha: "com 💪",
  quero_receita: "com 😋",
  me_inspirou: "com 🌱",
};

// Textos das torcidas (as chaves são as da tabela cheers)
const CHEER_TEXTS: Record<string, string> = {
  bora: "Bora! 💪",
  voce_consegue: "Você consegue! 🌟",
  estou_com_voce: "Estou com você 💚",
  um_dia_de_cada_vez: "Um dia de cada vez 🌱",
  orgulho: "Tenho orgulho de você 🧡",
};

type Job = {
  recipientId: string;
  prefKey: string;
  title: string;
  body: string;
  data: Record<string, unknown>; // payload do push (navegação ao tocar)
  notification: {                // linha da tabela notifications
    type: NotificationType;
    actorId: string;
    postId?: number;
    commentId?: string;
    groupId?: string;
    content?: string | null;
  };
  // Curtidas e seguidas repetidas (curtir/descurtir/curtir) não geram aviso de novo
  dedupe?: boolean;
};

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const { table, record } = payload;
    const op: string = payload.op ?? "INSERT";

    const jobs = [
      ...(await buildNotificationJobs(table, record, op)),
      ...(await buildGoalJobs(table, record, op)),
    ];
    if (jobs.length === 0) {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 });
    }

    const messages = [];
    let saved = 0;
    for (const job of jobs) {
      // Bloqueio (em qualquer sentido): nem aviso, nem notificação
      if (await isBlocked(job.recipientId, job.notification.actorId)) continue;

      const recipient = await getRecipient(job.recipientId, job.prefKey);
      if (!recipient) continue;

      const stored = await saveNotification(job);
      if (stored.duplicate) continue;
      if (stored.id) saved++;

      if (!recipient.push_token) continue;
      messages.push({
        to: recipient.push_token,
        sound: "default",
        title: job.title,
        body: job.body,
        data: { ...job.data, notificationId: stored.id },
      });
    }

    if (messages.length > 0) {
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
      });
    }

    return new Response(JSON.stringify({ saved, sent: messages.length }), { status: 200 });
  } catch (err) {
    console.error("send-push-notification error:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});

// Existe bloqueio entre as duas pessoas (migration 0027)?
async function isBlocked(a: string, b: string): Promise<boolean> {
  if (!a || !b || a === b) return false;
  const { data } = await supabase
    .from("blocks")
    .select("blocker_id")
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  return !!data && data.length > 0;
}

// ── Busca token + preferência do destinatário ──────────────────────────────────
// Retorna null se o perfil não existe ou se o tipo está desligado nas preferências.
// push_token pode ser nulo (a notificação ainda vai para a lista, só não vira push).
async function getRecipient(userId: string, prefKey: string) {
  const { data } = await supabase
    .from("profiles")
    .select("push_token, notification_prefs")
    .eq("id", userId)
    .maybeSingle();

  if (!data) return null;
  const enabled = data.notification_prefs?.[prefKey] ?? true;
  if (!enabled) return null;
  return data;
}

// ── Grava a notificação na tabela (falha aqui não impede o push) ───────────────
async function saveNotification(job: Job): Promise<{ id: string | null; duplicate: boolean }> {
  const n = job.notification;
  try {
    if (job.dedupe) {
      let query = supabase
        .from("notifications")
        .select("id")
        .eq("user_id", job.recipientId)
        .eq("actor_id", n.actorId)
        .eq("type", n.type)
        .limit(1);
      if (n.postId != null) query = query.eq("post_id", n.postId);
      if (n.commentId) query = query.eq("comment_id", n.commentId);
      const { data: existing } = await query;
      if (existing && existing.length > 0) return { id: null, duplicate: true };
    }

    const { data, error } = await supabase
      .from("notifications")
      .insert({
        user_id: job.recipientId,
        actor_id: n.actorId,
        type: n.type,
        post_id: n.postId ?? null,
        comment_id: n.commentId ?? null,
        group_id: n.groupId ?? null,
        content: n.content ? n.content.slice(0, 200) : null,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { id: data.id, duplicate: false };
  } catch (err) {
    console.error("saveNotification error:", err);
    return { id: null, duplicate: false };
  }
}

// ── Monta a(s) notificação(ões) a enviar, por tabela de origem ─────────────────
async function buildNotificationJobs(table: string, record: any, op: string): Promise<Job[]> {
  switch (table) {
    case "likes": {
      const { data: post } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", record.post_id)
        .maybeSingle();
      if (!post || post.user_id === record.user_id) return [];

      const actorName = await getUsername(record.user_id);
      return [{
        recipientId: post.user_id,
        prefKey: "likes",
        title: "Nutria",
        body: `@${actorName} curtiu seu post`,
        data: { type: "post", postId: record.post_id },
        notification: { type: "like", actorId: record.user_id, postId: record.post_id },
        dedupe: true,
      }];
    }

    case "post_reactions": {
      // Troca de reação: só atualiza o aviso que já existe (sem novo push)
      if (op === "UPDATE") {
        await supabase
          .from("notifications")
          .update({ content: record.reaction })
          .eq("type", "reaction")
          .eq("actor_id", record.user_id)
          .eq("post_id", record.post_id);
        return [];
      }

      const { data: post } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", record.post_id)
        .maybeSingle();
      if (!post || post.user_id === record.user_id) return [];

      const actorName = await getUsername(record.user_id);
      return [{
        recipientId: post.user_id,
        prefKey: "likes",   // mesma preferência das curtidas
        title: "Nutria",
        body: `@${actorName} reagiu ${REACTION_LABELS[record.reaction] ?? "com 💚"} ao seu post`,
        data: { type: "post", postId: record.post_id },
        // content guarda o tipo da reação (o app monta o texto a partir dele)
        notification: { type: "reaction", actorId: record.user_id, postId: record.post_id, content: record.reaction },
        dedupe: true,
      }];
    }

    case "comment_likes": {
      const { data: comment } = await supabase
        .from("comments")
        .select("user_id, post_id, content")
        .eq("id", record.comment_id)
        .maybeSingle();
      if (!comment || comment.user_id === record.user_id) return [];

      const actorName = await getUsername(record.user_id);
      return [{
        recipientId: comment.user_id,
        prefKey: "likes",
        title: "Nutria",
        body: `@${actorName} curtiu seu comentário: ${truncate(comment.content)}`,
        data: { type: "post", postId: comment.post_id, commentId: record.comment_id },
        notification: {
          type: "comment_like",
          actorId: record.user_id,
          postId: comment.post_id,
          commentId: record.comment_id,
          content: comment.content,
        },
        dedupe: true,
      }];
    }

    case "posts": {
      // Refeição ligada a uma receita (ao publicar ou ao ligar depois): avisa o autor da receita
      const recipeJobs: Job[] = [];
      if (record.recipe_post_id) {
        const { data: recipePost } = await supabase
          .from("posts")
          .select("user_id, recipe")
          .eq("id", record.recipe_post_id)
          .maybeSingle();
        if (recipePost && recipePost.user_id !== record.user_id) {
          const actor = await getUsername(record.user_id);
          const title = recipePost.recipe?.title ?? "sua receita";
          recipeJobs.push({
            recipientId: recipePost.user_id,
            prefKey: "recipes",
            title: "Nutria",
            body: `@${actor} fez sua receita: ${truncate(title)}`,
            data: { type: "post", postId: record.id },
            // content guarda o título da receita (o app monta o texto a partir dele)
            notification: { type: "recipe_made", actorId: record.user_id, postId: record.id, content: title },
            dedupe: true,
          });
        }
      }

      // Menções na legenda: só no post novo (edição de grupos não reenvia)
      if (op === "UPDATE") return recipeJobs;
      const mentionedIds = await resolveMentions(record.caption, record.user_id);
      if (mentionedIds.length === 0) return recipeJobs;

      const actorName = await getUsername(record.user_id);
      const mentionJobs: Job[] = mentionedIds.map((id) => ({
        recipientId: id,
        prefKey: "mentions",
        title: "Nutria",
        body: `@${actorName} mencionou você em um post: ${truncate(record.caption)}`,
        data: { type: "post", postId: record.id },
        notification: {
          type: "mention" as const,
          actorId: record.user_id,
          postId: record.id,
          content: record.caption,
        },
      }));
      return [...recipeJobs, ...mentionJobs];
    }

    case "comments": {
      const { data: post } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", record.post_id)
        .maybeSingle();

      const actorName = await getUsername(record.user_id);

      // Resposta a outro comentário: o aviso vai para quem foi respondido
      // (reply_to_user_id; se faltar, o autor do comentário raiz).
      let replyRecipient: string | null = null;
      if (record.parent_id) {
        replyRecipient = record.reply_to_user_id ?? null;
        if (!replyRecipient) {
          const { data: parent } = await supabase
            .from("comments")
            .select("user_id")
            .eq("id", record.parent_id)
            .maybeSingle();
          replyRecipient = parent?.user_id ?? null;
        }
        if (replyRecipient === record.user_id) replyRecipient = null; // respondeu a si mesmo
      }

      // Quem recebe o aviso de resposta não recebe também o de menção: a resposta
      // já começa com o @ da pessoa, e seriam dois avisos para o mesmo comentário.
      const mentionedIds = (await resolveMentions(record.content, record.user_id))
        .filter((id) => id !== replyRecipient);
      const jobs: Job[] = mentionedIds.map((id) => ({
        recipientId: id,
        prefKey: "mentions",
        title: "Nutria",
        body: `@${actorName} mencionou você em um comentário: ${truncate(record.content)}`,
        data: { type: "post", postId: record.post_id, commentId: record.id },
        notification: {
          type: "mention" as const,
          actorId: record.user_id,
          postId: record.post_id,
          commentId: record.id,
          content: record.content,
        },
      }));

      if (replyRecipient) {
        jobs.push({
          recipientId: replyRecipient,
          prefKey: "comments",
          title: "Nutria",
          body: `@${actorName} respondeu seu comentário: ${truncate(record.content)}`,
          data: { type: "post", postId: record.post_id, commentId: record.id },
          notification: {
            type: "reply",
            actorId: record.user_id,
            postId: record.post_id,
            commentId: record.id,
            content: record.content,
          },
        });
      }

      // Dono do post: avisa do comentário, a menos que já tenha recebido outro aviso
      // deste mesmo comentário (menção ou resposta): evita duplicar.
      if (
        post &&
        post.user_id !== record.user_id &&
        !mentionedIds.includes(post.user_id) &&
        post.user_id !== replyRecipient
      ) {
        jobs.push({
          recipientId: post.user_id,
          prefKey: "comments",
          title: "Nutria",
          body: `@${actorName} comentou: ${truncate(record.content)}`,
          data: { type: "post", postId: record.post_id, commentId: record.id },
          notification: {
            type: "comment",
            actorId: record.user_id,
            postId: record.post_id,
            commentId: record.id,
            content: record.content,
          },
        });
      }
      return jobs;
    }

    // Marco de ofensiva (3, 7, 30 ou 100 dias), inserido pelo banco ao postar
    case "streak_milestones": {
      if (record.seen) return [];
      const days = Number(record.milestone);
      return [{
        recipientId: record.user_id,
        prefKey: "goals",
        title: `${days} dias de ofensiva! 🔥`,
        body: "Você alcançou uma nova conquista de ofensiva.",
        data: { type: "streak_milestone" },
        // content guarda os dias do marco (o app monta o texto a partir dele)
        notification: { type: "streak_milestone", actorId: record.user_id, content: String(days) },
      }];
    }

    // Torcida: mensagem curta de apoio (migration 0026). A preferência "cheers" desliga o aviso;
    // quem desligou também não recebe a torcida (o banco recusa).
    case "cheers": {
      const actorName = await getUsername(record.sender_id);
      const text = CHEER_TEXTS[record.message] ?? "Torcida";
      return [{
        recipientId: record.recipient_id,
        prefKey: "cheers",
        title: "Torcida 💚",
        body: `@${actorName} mandou uma torcida pra você: ${text}`,
        data: { type: "profile", userId: record.sender_id },
        // content guarda o texto da torcida (o app mostra como trecho)
        notification: { type: "cheer", actorId: record.sender_id, content: text },
      }];
    }

    case "follows": {
      const actorName = await getUsername(record.follower_id);
      return [{
        recipientId: record.following_id,
        prefKey: "follows",
        title: "Nutria",
        body: `@${actorName} começou a seguir você`,
        data: { type: "profile", userId: record.follower_id },
        notification: { type: "follow", actorId: record.follower_id },
        dedupe: true,
      }];
    }

    case "group_messages": {
      const { data: members } = await supabase
        .from("group_members")
        .select("user_id")
        .eq("group_id", record.group_id)
        .eq("status", "approved")
        .neq("user_id", record.user_id);
      if (!members?.length) return [];

      const [actorName, group] = await Promise.all([
        getUsername(record.user_id),
        supabase.from("groups").select("name").eq("id", record.group_id).maybeSingle().then((r) => r.data),
      ]);

      return members.map((m) => ({
        recipientId: m.user_id,
        prefKey: "group_messages",
        title: group?.name ?? "Grupo",
        body: `@${actorName}: ${truncate(record.content)}`,
        data: { type: "group_message", groupId: record.group_id },
        notification: {
          type: "group_message" as const,
          actorId: record.user_id,
          groupId: record.group_id,
          content: record.content,
        },
      }));
    }

    default:
      return [];
  }
}

// ── Menções: "@username" no texto → ids dos usuários existentes ───────────────
// Mesma regra do app (src/utils/mentions.js): username [a-z0-9._]{3,20}, e o "@"
// só conta no início ou depois de um caractere que não seja de username.
async function resolveMentions(text: string | null, actorId: string): Promise<string[]> {
  if (!text) return [];
  const usernames = new Set<string>();
  for (const m of text.matchAll(/(^|[^a-z0-9._])@([a-z0-9._]{3,20})/gi)) {
    const username = m[2].replace(/\.+$/, "").toLowerCase();
    if (username.length >= 3) usernames.add(username);
  }
  if (usernames.size === 0) return [];

  const { data } = await supabase
    .from("profiles")
    .select("id")
    .in("username", [...usernames]);
  return (data ?? []).map((p) => p.id).filter((id) => id !== actorId);
}

async function getUsername(userId: string) {
  const { data } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
  return data?.username ?? "alguém";
}

function truncate(text: string, max = 80) {
  if (!text) return "";
  return text.length > max ? text.slice(0, max) + "…" : text;
}

// ── Meta da semana ─────────────────────────────────────────────────────────────
// Mesmas regras de src/utils/weeklyGoals.js (profiles.weekly_goal); ao mudar uma, mude a outra.
//   variety     — os 5 grupos alimentares nos posts da semana
//   consistency — posts em 5 dias diferentes
//   full_day    — café da manhã, almoço, lanche e jantar
//   encourage   — curtir/reagir/comentar em 5 posts de outras pessoas
const GOAL_GROUP_KEYS = ["vegetais", "frutas", "proteina", "carboidrato", "gordura_boa"];
const FULL_DAY_MEALS = ["cafe_da_manha", "almoco", "lanche", "jantar"];
const GOAL_TARGET = 5;

const GOAL_BODY: Record<string, string> = {
  variety: "Você variou o prato em todos os grupos esta semana.",
  consistency: "Você postou em 5 dias diferentes esta semana.",
  full_day: "Você registrou todas as refeições do dia esta semana.",
  encourage: "Você incentivou 5 posts esta semana.",
};

// Início da semana (segunda 00:00) no horário de Brasília (UTC-3), em ISO UTC
function startOfWeekBRT(now = new Date()): string {
  const brt = new Date(now.getTime() - 3 * 3600 * 1000);          // relógio de Brasília lido como UTC
  const sinceMonday = (brt.getUTCDay() + 6) % 7;                   // segunda = 0
  const mondayBrt = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() - sinceMonday);
  return new Date(mondayBrt + 3 * 3600 * 1000).toISOString();
}

// Dia (horário de Brasília) de um timestamp, como "2026-10-20"
const brtDay = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);

async function postsGoalDone(goal: string, userId: string, weekStart: string): Promise<boolean> {
  const { data: posts } = await supabase
    .from("posts")
    .select("created_at, food_groups, meal_type")
    .eq("user_id", userId)
    .eq("post_type", "meal")   // receitas não contam na meta semanal
    .gte("created_at", weekStart);
  const week = posts ?? [];

  if (goal === "consistency") {
    return new Set(week.map((p) => brtDay(p.created_at))).size >= GOAL_TARGET;
  }
  if (goal === "full_day") {
    const got = new Set(week.map((p) => p.meal_type));
    return FULL_DAY_MEALS.every((m) => got.has(m));
  }
  const reached = new Set<string>();
  for (const p of week) {
    for (const g of p.food_groups ?? []) if (GOAL_GROUP_KEYS.includes(g)) reached.add(g);
  }
  return reached.size >= GOAL_GROUP_KEYS.length;
}

async function encourageGoalDone(userId: string, weekStart: string): Promise<boolean> {
  const [likes, reacts, comments] = await Promise.all([
    supabase.from("likes").select("post_id").eq("user_id", userId).gte("created_at", weekStart),
    supabase.from("post_reactions").select("post_id").eq("user_id", userId).gte("created_at", weekStart),
    supabase.from("comments").select("post_id").eq("user_id", userId).gte("created_at", weekStart),
  ]);
  const ids = new Set<number>();
  for (const r of [likes, reacts, comments]) for (const row of r.data ?? []) ids.add(row.post_id);
  if (ids.size < GOAL_TARGET) return false;
  const { data: posts } = await supabase.from("posts").select("id, user_id").in("id", [...ids]);
  return (posts ?? []).filter((p) => p.user_id !== userId).length >= GOAL_TARGET;
}

// Avisa quando a meta escolhida fecha. Posts mexem nas metas de post; curtidas, reações e
// comentários só na "Incentivar". Uma vez por semana, qualquer que seja a meta.
async function buildGoalJobs(table: string, record: any, op: string): Promise<Job[]> {
  const userId: string | undefined = record?.user_id;
  if (!userId) return [];
  if (table === "posts") {
    // edição só interessa se mexeu nos grupos (o trigger já filtra)
  } else if (["likes", "comments", "post_reactions"].includes(table)) {
    if (op === "UPDATE") return [];
  } else {
    return [];
  }

  const { data: profile } = await supabase.from("profiles").select("weekly_goal").eq("id", userId).maybeSingle();
  const goal: string = profile?.weekly_goal ?? "variety";
  // posts não mexem em "Incentivar"; interações só mexem nela
  if ((table === "posts") === (goal === "encourage")) return [];

  const weekStart = startOfWeekBRT();
  const done = goal === "encourage"
    ? await encourageGoalDone(userId, weekStart)
    : await postsGoalDone(goal, userId, weekStart);
  if (!done) return [];

  const { data: already } = await supabase
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "goal_completed")
    .gte("created_at", weekStart)
    .limit(1);
  if (already && already.length > 0) return [];

  return [{
    recipientId: userId,
    prefKey: "goals",
    title: "Meta da semana concluída! 🎉",
    body: GOAL_BODY[goal] ?? GOAL_BODY.variety,
    data: { type: "goals" },
    // content guarda qual meta foi concluída (o app monta o texto a partir dela)
    notification: { type: "goal_completed", actorId: userId, content: goal },
  }];
}
