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

type NotificationType = "like" | "comment_like" | "comment" | "reply" | "mention" | "follow" | "group_message";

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

    const jobs = await buildNotificationJobs(table, record);
    if (jobs.length === 0) {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 });
    }

    const messages = [];
    let saved = 0;
    for (const job of jobs) {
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
async function buildNotificationJobs(table: string, record: any): Promise<Job[]> {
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
      // Menções na legenda do post novo
      const mentionedIds = await resolveMentions(record.caption, record.user_id);
      if (mentionedIds.length === 0) return [];

      const actorName = await getUsername(record.user_id);
      return mentionedIds.map((id) => ({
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
