// src/utils/reactions.js
//
// Reações com significado. Cada pessoa tem no máximo uma reação por post (uma linha em
// `likes`, com a coluna `reaction`); as curtidas antigas valem como o coração, o padrão.

import { supabase } from '../../supabase';

export const DEFAULT_REACTION = 'heart';

export const REACTIONS = [
  { key: 'heart',         emoji: '❤️', label: 'Curtir' },
  { key: 'boa_escolha',   emoji: '💪', label: 'Boa escolha' },
  { key: 'quero_receita', emoji: '😋', label: 'Quero a receita' },
  { key: 'me_inspirou',   emoji: '🌱', label: 'Me inspirou' },
];

export const getReaction = (key) => REACTIONS.find(r => r.key === key) ?? null;

// O que acontece ao tocar (picked indefinido: liga/desliga o coração) ou ao escolher uma
// reação no seletor (escolher a que já está marcada remove). Retorna a reação nova ou null.
export function nextReaction(current, picked) {
  if (picked === undefined) return current ? null : DEFAULT_REACTION;
  return picked === current ? null : picked;
}

// Campos do post depois de mudar a reação (para a atualização otimista)
export function applyReaction(post, next) {
  const prev = post.userReaction ?? (post.userLiked ? DEFAULT_REACTION : null);
  const reactions = { ...(post.reactions ?? (post.likes_count > 0 ? { [DEFAULT_REACTION]: post.likes_count } : {})) };
  if (prev) reactions[prev] = Math.max(0, (reactions[prev] ?? 1) - 1);
  if (next) reactions[next] = (reactions[next] ?? 0) + 1;
  for (const k of Object.keys(reactions)) if (!reactions[k]) delete reactions[k];
  return {
    userReaction: next,
    userLiked: !!next,
    likes_count: Math.max(0, (post.likes_count ?? 0) + (next ? 1 : 0) - (prev ? 1 : 0)),
    reactions,
  };
}

// Reações mais usadas do post, da mais para a menos frequente (até `max` ícones)
export function topReactions(post, max = 3) {
  const map = post.reactions ?? {};
  const entries = Object.entries(map).filter(([k, n]) => n > 0 && getReaction(k));
  if (entries.length === 0) return post.likes_count > 0 ? [DEFAULT_REACTION] : [];
  return entries.sort((a, b) => b[1] - a[1]).slice(0, max).map(([k]) => k);
}

// "3 curtidas" quando só há corações; "3 reações" quando há outras
export function reactionsLabel(post) {
  const n = post.likes_count ?? 0;
  const onlyHearts = Object.keys(post.reactions ?? {}).every(k => k === DEFAULT_REACTION);
  if (onlyHearts) return `${n} ${n === 1 ? 'curtida' : 'curtidas'}`;
  return `${n} ${n === 1 ? 'reação' : 'reações'}`;
}

// Grava a mudança de `prev` para `next` e ajusta o contador. Lança erro se falhar.
export async function persistReaction({ postId, userId, prev, next }) {
  if (prev === next) return;
  if (!next) {
    const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
    await supabase.rpc('decrement_likes', { post_id: postId });
    return;
  }
  if (!prev) {
    const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: userId, reaction: next });
    if (error) throw error;
    await supabase.rpc('increment_likes', { post_id: postId });
    return;
  }
  // troca: a contagem não muda; .select() mostra se a política deixou atualizar
  const { data, error } = await supabase.from('likes')
    .update({ reaction: next }).eq('post_id', postId).eq('user_id', userId).select('post_id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Não foi possível trocar a reação.');
}

// Reação do usuário em cada post: { [postId]: reaction } (uma consulta só)
export async function fetchUserReactions(postIds, userId) {
  if (!userId || !postIds?.length) return {};
  const { data } = await supabase.from('likes').select('post_id, reaction').eq('user_id', userId).in('post_id', postIds);
  const map = {};
  for (const row of data ?? []) map[row.post_id] = row.reaction ?? DEFAULT_REACTION;
  return map;
}

// Anota userReaction/userLiked em cada post
export async function withUserReactions(posts, userId) {
  const map = await fetchUserReactions(posts.map(p => p.id), userId);
  return posts.map(p => ({ ...p, userReaction: map[p.id] ?? null, userLiked: !!map[p.id] }));
}
