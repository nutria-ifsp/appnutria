// supabase/functions/streak-reminder/index.ts
//
// Disparada uma vez por dia via pg_cron (ver migrations/0002_streak_reminder_cron.sql).
// Notifica usuários com sequência ativa que ainda não postaram hoje.
//
// Deploy esta function com --no-verify-jwt (ver README da pasta supabase/),
// já que ela é chamada só pelo cron interno do banco, sem usuário autenticado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

Deno.serve(async (_req) => {
  try {
    const today = new Date().toISOString().slice(0, 10);

    const { data: users, error } = await supabase
      .from("profiles")
      .select("id, push_token, notification_prefs, streak, last_streak_update")
      .gt("streak", 0)
      .not("push_token", "is", null)
      .or(`last_streak_update.is.null,last_streak_update.lt.${today}`);

    if (error) throw error;

    const messages = (users ?? [])
      .filter((u) => (u.notification_prefs?.streak_reminder ?? true))
      .map((u) => ({
        to: u.push_token,
        sound: "default",
        title: "Nutria",
        body: `Você está com ${u.streak} ${u.streak === 1 ? "dia" : "dias"} de sequência — poste hoje para não perder!`,
        data: { type: "streak" },
      }));

    // Expo recomenda lotes de até 100 mensagens por request
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(batch),
      });
    }

    return new Response(JSON.stringify({ sent: messages.length }), { status: 200 });
  } catch (err) {
    console.error("streak-reminder error:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
