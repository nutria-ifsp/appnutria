// supabase/functions/export-my-data/index.ts
//
// Exportação dos dados da própria pessoa (LGPD), chamada pelo app em Configurações > Privacidade e
// dados. Pode ficar com "Verify JWT" LIGADO (padrão): quem chama é uma pessoa logada.
//
// Reúne, com a service role e sempre filtrando pelo id de quem pediu: perfil, dados de saúde, posts,
// comentários, curtidas, reações, posts salvos, seguidores e seguindo (só os nomes de usuário), grupos
// e mensagens, metas, ofensiva, notificações, despensa, análises de refeição e denúncias feitas.
// As fotos aparecem como links (URL) nos posts. Devolve um JSON.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Linhas de uma tabela onde `column` é o id da pessoa. Falha em uma tabela não derruba a exportação.
async function rows(table: string, column: string, uid: string, select = "*") {
  const { data, error } = await admin.from(table).select(select).eq(column, uid);
  if (error) {
    console.error(`export-my-data: ${table}:`, error.message);
    return { erro: `não foi possível ler ${table}` };
  }
  return data ?? [];
}

async function usernames(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const { data } = await admin.from("profiles").select("id, username").in("id", ids);
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.username]));
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const user = auth?.user;
    if (authError || !user) return json({ error: "unauthorized" }, 401);
    const uid = user.id;

    const [followersRaw, followingRaw] = await Promise.all([
      rows("follows", "following_id", uid),
      rows("follows", "follower_id", uid),
    ]);
    const followers = Array.isArray(followersRaw) ? followersRaw : [];
    const following = Array.isArray(followingRaw) ? followingRaw : [];
    const names = await usernames([...followers.map((f) => f.follower_id), ...following.map((f) => f.following_id)]);

    const memberships = await rows("group_members", "user_id", uid);
    const groupIds = Array.isArray(memberships) ? memberships.map((m) => m.group_id) : [];
    const { data: groups } = groupIds.length
      ? await admin.from("groups").select("id, name").in("id", groupIds)
      : { data: [] };

    const result = {
      exportado_em: new Date().toISOString(),
      aviso: "Dados da sua conta no Nutria. As fotos aparecem como links (URL) nos posts e no perfil.",
      conta: { id: uid, email: user.email, criada_em: user.created_at },
      perfil: await rows("profiles", "id", uid),
      saude_e_alimentacao: await rows("profile_health", "user_id", uid),
      posts: await rows("posts", "user_id", uid),
      comentarios: await rows("comments", "user_id", uid),
      curtidas_em_posts: await rows("likes", "user_id", uid),
      curtidas_em_comentarios: await rows("comment_likes", "user_id", uid),
      reacoes: await rows("post_reactions", "user_id", uid),
      posts_salvos: await rows("saved_posts", "user_id", uid),
      seguidores: followers.map((f) => ({ usuario: names[f.follower_id] ?? null, desde: f.created_at ?? null })),
      seguindo: following.map((f) => ({ usuario: names[f.following_id] ?? null, desde: f.created_at ?? null })),
      grupos: memberships,
      grupos_nomes: groups ?? [],
      mensagens_de_grupo: await rows("group_messages", "user_id", uid),
      metas_semanais_concluidas: await rows("weekly_goal_results", "user_id", uid),
      ofensiva_dias: await rows("streak_days", "user_id", uid),
      ofensiva_marcos: await rows("streak_milestones", "user_id", uid),
      notificacoes_recebidas: await rows("notifications", "user_id", uid),
      despensa: await rows("pantry_items", "user_id", uid),
      analises_de_refeicao: await rows("meal_analyses", "user_id", uid),
      denuncias_feitas: await rows("reports", "reporter_id", uid),
    };

    return json(result);
  } catch (err) {
    console.error("export-my-data error:", err);
    return json({ error: "server_error" }, 500);
  }
});
