// src/utils/blocks.js
//
// Bloquear usuários (migration 0027). O bloqueio é silencioso: a pessoa bloqueada não recebe aviso. As
// regras (esconder conteúdo nos dois sentidos, impedir comentar, curtir, seguir e torcer) ficam no banco.

import { supabase } from '../../supabase';

// Bloqueia e já desfaz o follow nos dois sentidos
export async function blockUser(targetId) {
  const { error } = await supabase.rpc('block_user', { p_target: targetId });
  if (error) console.warn('blocks.blockUser:', error.message);
  return { ok: !error };
}

export async function unblockUser(blockerId, targetId) {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', targetId);
  if (error) console.warn('blocks.unblockUser:', error.message);
  return { ok: !error };
}

// [{ id, username, full_name, avatar_url, blocked_at }], do bloqueio mais recente para o mais antigo
export async function fetchBlockedUsers() {
  const { data, error } = await supabase.rpc('get_blocked_users');
  if (error) {
    console.warn('blocks.fetchBlockedUsers:', error.message);
    return [];
  }
  return data ?? [];
}

// Texto da confirmação de bloqueio
export const blockConfirmText = 'Vocês deixam de se seguir e não veem mais o conteúdo um do outro. A pessoa não é avisada. Dá para desbloquear em Configurações > Privacidade e dados.';
