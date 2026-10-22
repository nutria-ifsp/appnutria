// supabase/functions/delete-account/index.ts
//
// Exclusão de conta, chamada pelo app (Configurações → Excluir conta) com o login da própria pessoa.
// Pode ficar com "Verify JWT" LIGADO (padrão): diferente das outras functions, quem chama é uma
// pessoa logada, não o banco.
//
// Corpo: { password, confirm } — a senha é conferida aqui e o texto de confirmação precisa ser "EXCLUIR".
//
// Passos:
//   1. confere o login, a senha e a confirmação;
//   2. prepare_account_deletion(): passa os grupos para outros membros (ou apaga os que ficariam vazios)
//      e impede apagar a última pessoa admin;
//   3. remove do Storage as imagens da pessoa (posts, avatar e fotos de grupos que não ficaram com ninguém);
//   4. apaga o usuário da autenticação, o que apaga em cascata perfil, posts, comentários, curtidas,
//      follows, mensagens de grupo, notificações etc. As denúncias ficam (veja a migration 0024).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Apaga todos os arquivos de uma "pasta" do bucket
async function removeFolder(bucket: string, folder: string, keep: (path: string) => boolean = () => false) {
  while (true) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 100 });
    if (error) throw error;
    const files = (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`).filter((p) => !keep(p));
    if (files.length === 0) return;
    const { error: rmError } = await admin.storage.from(bucket).remove(files);
    if (rmError) throw rmError;
    // quando algum arquivo é mantido, a lista não encolhe: para depois de uma passada
    if ((data ?? []).length < 100 || files.length < (data ?? []).length) return;
  }
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const user = auth?.user;
    if (authError || !user) return json({ error: "unauthorized" }, 401);

    const { password, confirm } = await req.json();
    if (confirm !== "EXCLUIR") return json({ error: "bad_confirmation" }, 400);
    if (!password || !user.email) return json({ error: "wrong_password" }, 403);

    // Senha: confere de verdade, com um cliente à parte (não mexe na sessão do app)
    const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: pwError } = await anon.auth.signInWithPassword({ email: user.email, password });
    if (pwError) return json({ error: "wrong_password" }, 403);

    const uid = user.id;

    // Grupos e última pessoa admin
    const { error: prepError } = await admin.rpc("prepare_account_deletion", { p_user: uid });
    if (prepError) {
      if (String(prepError.message).includes("last_admin")) return json({ error: "last_admin" }, 409);
      throw prepError;
    }

    // Storage: posts/<uid>/*, avatars (<uid>/avatar.jpg e <uid>-avatar-*.jpg) e groups/<uid>/* de group_avatars
    await removeFolder("posts", uid);
    await removeFolder("avatars", uid);
    const { data: oldAvatars, error: avError } = await admin.storage.from("avatars").list("", { limit: 100, search: `${uid}-avatar` });
    if (avError) throw avError;
    const avatarFiles = (oldAvatars ?? []).filter((f) => f.id && f.name.startsWith(`${uid}-avatar`)).map((f) => f.name);
    if (avatarFiles.length > 0) await admin.storage.from("avatars").remove(avatarFiles);

    // Fotos de grupos: fica a dos grupos que passaram para outra pessoa
    const { data: groups } = await admin.from("groups").select("image_url");
    const usedGroupImages = new Set((groups ?? []).map((g) => g.image_url).filter(Boolean));
    const groupMarker = "/storage/v1/object/public/group_avatars/";
    await removeFolder("group_avatars", `groups/${uid}`, (path) => {
      for (const u of usedGroupImages) {
        if (typeof u === "string" && u.includes(groupMarker) && decodeURIComponent(u.split(groupMarker)[1]) === path) return true;
      }
      return false;
    });

    // Por último, a conta (cascata para os dados)
    const { error: delError } = await admin.auth.admin.deleteUser(uid);
    if (delError) throw delError;

    return json({ deleted: true });
  } catch (err) {
    console.error("delete-account error:", err);
    return json({ error: "server_error", detail: String(err) }, 500);
  }
});
