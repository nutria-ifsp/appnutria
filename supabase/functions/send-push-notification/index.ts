// supabase/functions/send-push-notification/index.ts
//
// Disparada pelos webhooks de banco (ver migrations/0001_push_notifications_setup.sql)
// a cada INSERT em likes, comment_likes, comments, follows, group_messages ou posts
// (posts só interessa para menções na legenda).
// Resolve quem deve receber o push, respeita as preferências de notificação
// do destinatário e envia via Expo Push API.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const { table, record } = payload;

    const jobs = await buildNotificationJobs(table, record);
    if (jobs.length === 0) {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 });
    }

    const messages = [];
    for (const job of jobs) {
      const recipient = await getRecipient(job.recipientId, job.prefKey);
      if (!recipient) continue;
      messages.push({
        to: recipient.push_token,
        sound: "default",
        title: job.title,
        body: job.body,
        data: job.data,
      });
    }

    if (messages.length > 0) {
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
      });
    }

    return new Response(JSON.stringify({ sent: messages.length }), { status: 200 });
  } catch (err) {
    console.error("send-push-notification error:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});

// ── Busca token + preferência do destinatário; retorna null se não deve notificar ──
async function getRecipient(userId: string, prefKey: string) {
  const { data } = await supabase
    .from("profiles")
    .select("push_token, notification_prefs")
    .eq("id", userId)
    .maybeSingle();

  if (!data?.push_token) return null;
  const enabled = data.notification_prefs?.[prefKey] ?? true;
  if (!enabled) return null;
  return data;
}

// ── Monta a(s) notificação(ões) a enviar, por tabela de origem ─────────────────
async function buildNotificationJobs(table: string, record: any) {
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
        data: { type: "post", postId: comment.post_id },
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
      }));
    }

    case "comments": {
      const { data: post } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", record.post_id)
        .maybeSingle();

      const actorName = await getUsername(record.user_id);
      const mentionedIds = await resolveMentions(record.content, record.user_id);
      const jobs = mentionedIds.map((id) => ({
        recipientId: id,
        prefKey: "mentions",
        title: "Nutria",
        body: `@${actorName} mencionou você em um comentário: ${truncate(record.content)}`,
        data: { type: "post", postId: record.post_id },
      }));

      // Dono do post: avisa do comentário, a menos que já tenha recebido a
      // notificação de menção (evita dois pushes para o mesmo comentário).
      if (post && post.user_id !== record.user_id && !mentionedIds.includes(post.user_id)) {
        jobs.push({
          recipientId: post.user_id,
          prefKey: "comments",
          title: "Nutria",
          body: `@${actorName} comentou: ${truncate(record.content)}`,
          data: { type: "post", postId: record.post_id },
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
