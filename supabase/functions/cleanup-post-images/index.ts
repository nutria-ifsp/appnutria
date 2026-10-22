// supabase/functions/cleanup-post-images/index.ts
//
// Chamada pelo trigger posts_cleanup_images (migration 0024) depois que um post é apagado, por
// qualquer caminho (a própria pessoa, a moderação ou a exclusão da conta). Remove do bucket "posts"
// as fotos do post.
//
// Deploy com --no-verify-jwt (chamada só pelo pg_net do banco). Como o endereço é público, a função
// nunca confia no corpo: só apaga um arquivo se nenhum post existente ainda usa a mesma URL.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const BUCKET = "posts";
const MARKER = `/storage/v1/object/public/${BUCKET}/`;

// URL pública → caminho dentro do bucket (null se não for deste bucket)
function pathFromUrl(url: string): string | null {
  const i = url.indexOf(MARKER);
  if (i < 0) return null;
  return decodeURIComponent(url.slice(i + MARKER.length).split("?")[0]);
}

async function stillUsed(url: string): Promise<boolean> {
  const byCover = await supabase.from("posts").select("id", { count: "exact", head: true }).eq("image_url", url);
  if ((byCover.count ?? 0) > 0) return true;
  const byList = await supabase.from("posts").select("id", { count: "exact", head: true }).contains("image_urls", [url]);
  return (byList.count ?? 0) > 0;
}

Deno.serve(async (req) => {
  try {
    const { record } = await req.json();
    const urls: string[] = [...new Set<string>([record?.image_url, ...(record?.image_urls ?? [])].filter(Boolean))];

    const paths: string[] = [];
    for (const url of urls) {
      const path = pathFromUrl(url);
      if (path && !(await stillUsed(url))) paths.push(path);
    }

    if (paths.length > 0) {
      const { error } = await supabase.storage.from(BUCKET).remove(paths);
      if (error) throw error;
    }
    return new Response(JSON.stringify({ removed: paths.length }), { status: 200 });
  } catch (err) {
    console.error("cleanup-post-images error:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
