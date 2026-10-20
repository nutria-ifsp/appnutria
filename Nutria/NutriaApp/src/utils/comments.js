// src/utils/comments.js
//
// Busca, envio e agrupamento de comentários — compartilhado por todas as telas que
// mostram posts (feed, detalhe, grupos), para o select e as colunas de resposta
// ficarem num lugar só.
//
// Respostas têm um único nível: `parent_id` aponta sempre para o comentário raiz.
// Ao responder a uma resposta, o app mantém o mesmo parent_id e guarda em
// `reply_to_user_id` quem foi respondido (é quem recebe a notificação).

import { supabase } from '../../supabase';
import { emitInteraction } from './goalEvents';

// A relação com profiles é qualificada de propósito: comments tem DUAS chaves para
// profiles (user_id = autor e reply_to_user_id = respondido) e, sem dizer qual, o
// PostgREST recusa a consulta inteira (PGRST201) — quebraria todos os comentários.
export const COMMENT_SELECT =
  'id, content, created_at, user_id, parent_id, reply_to_user_id, profiles!comments_user_id_fkey ( id, username, avatar_url, hide_my_counts )';

export async function fetchPostComments(postId) {
  const { data, error } = await supabase
    .from('comments')
    .select(COMMENT_SELECT)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) { console.warn('fetchPostComments:', error.message); return []; }
  return data ?? [];
}

// reply: { parentId, replyToUserId } — só vai para o banco quando é uma resposta
export async function insertComment({ postId, userId, content, reply }) {
  const row = { post_id: postId, user_id: userId, content: content.trim() };
  if (reply?.parentId) {
    row.parent_id = reply.parentId;
    row.reply_to_user_id = reply.replyToUserId ?? null;
  }
  const { data, error } = await supabase
    .from('comments')
    .insert(row)
    .select(COMMENT_SELECT)
    .single();
  if (error) { console.warn('insertComment:', error.message); return null; }
  emitInteraction();
  return data;
}

// Agrupa a lista plana em threads: [{ comment, replies }], na ordem cronológica.
// Resposta cujo pai não está na lista (ex.: pai apagado) vira comentário raiz.
export function groupComments(comments) {
  const ids = new Set(comments.map(c => c.id));
  const repliesByParent = {};
  const roots = [];
  for (const c of comments) {
    if (c.parent_id && ids.has(c.parent_id)) {
      if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
      repliesByParent[c.parent_id].push(c);
    } else {
      roots.push(c);
    }
  }
  return roots.map(c => ({ comment: c, replies: repliesByParent[c.id] ?? [] }));
}
