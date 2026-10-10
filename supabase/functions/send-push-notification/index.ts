// supabase/functions/send-push-notification/index.ts
//
// Disparada pelos webhooks de banco (ver migrations/0001_push_notifications_setup.sql)
// a cada INSERT em likes, comments, follows ou group_messages.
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

    case "comments": {
      const { data: post } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", record.post_id)
        .maybeSingle();
      if (!post || post.user_id === record.user_id) return [];

      const actorName = await getUsername(record.user_id);
      return [{
        recipientId: post.user_id,
        prefKey: "comments",
        title: "Nutria",
        body: `@${actorName} comentou: ${truncate(record.content)}`,
        data: { type: "post", postId: record.post_id },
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

async function getUsername(userId: string) {
  const { data } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
  return data?.username ?? "alguém";
}

function truncate(text: string, max = 80) {
  if (!text) return "";
  return text.length > max ? text.slice(0, max) + "…" : text;
}
