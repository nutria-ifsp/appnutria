// src/utils/reactions.js
//
// Curtida (coração) e reações com significado são coisas separadas: a curtida fica em
// `likes`, as reações em `post_reactions` (no máximo uma reação por pessoa e post).
// Uma pessoa pode curtir e reagir ao mesmo post.

import { Alert } from 'react-native';
import { supabase } from '../../supabase';
import { emitInteraction } from './goalEvents';

export const REACTIONS = [
  { key: 'boa_escolha',   emoji: '💪', label: 'Boa escolha' },
  { key: 'quero_receita', emoji: '😋', label: 'Quero a receita' },
  { key: 'me_inspirou',   emoji: '🌱', label: 'Me inspirou' },
];

export const getReaction = (key) => REACTIONS.find(r => r.key === key) ?? null;

// Escolher a reação que já está marcada remove; escolher outra troca
export const nextReaction = (current, picked) => (picked === current ? null : picked);

// Reações mais usadas do post, da mais para a menos frequente (até `max`)
export function topReactions(post, max = 3) {
  return Object.entries(post.reactions ?? {})
    .filter(([k, n]) => n > 0 && getReaction(k))
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([k]) => k);
}

export const totalReactions = (post) =>
  Object.entries(post.reactions ?? {}).reduce((sum, [k, n]) => sum + (getReaction(k) ? n : 0), 0);

// ── Curtida ───────────────────────────────────────────────────────────────────

function applyLike(post) {
  const liked = !!post.userLiked;
  return { userLiked: !liked, likes_count: Math.max(0, (post.likes_count ?? 0) + (liked ? -1 : 1)) };
}

async function persistLike({ postId, userId, wasLiked }) {
  if (wasLiked) {
    const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
    await supabase.rpc('decrement_likes', { post_id: postId });
  } else {
    const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: userId });
    if (error) throw error;
    await supabase.rpc('increment_likes', { post_id: postId });
    emitInteraction();
  }
}

// `apply(fn)` aplica `fn(post) => post` ao post na tela (cada tela guarda os posts do seu jeito).
// Atualiza na hora e desfaz se a gravação falhar.
export async function likeOptimistic(post, userId, apply) {
  const wasLiked = !!post.userLiked;
  apply(p => ({ ...p, ...applyLike(p) }));
  try {
    await persistLike({ postId: post.id, userId, wasLiked });
  } catch (err) {
    console.warn('like:', err.message);
    apply(p => ({ ...p, userLiked: post.userLiked, likes_count: post.likes_count }));
  }
}

// ── Reação ────────────────────────────────────────────────────────────────────

function applyReaction(post, next) {
  const prev = post.userReaction ?? null;
  const reactions = { ...(post.reactions ?? {}) };
  if (prev) reactions[prev] = Math.max(0, (reactions[prev] ?? 1) - 1);
  if (next) reactions[next] = (reactions[next] ?? 0) + 1;
  for (const k of Object.keys(reactions)) if (!reactions[k]) delete reactions[k];
  return { userReaction: next, reactions };
}

async function persistReaction({ postId, userId, prev, next }) {
  if (prev === next) return;
  if (!next) {
    const { error } = await supabase.from('post_reactions').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
  } else if (!prev) {
    const { error } = await supabase.from('post_reactions').insert({ post_id: postId, user_id: userId, reaction: next });
    if (error) throw error;
    emitInteraction();
  } else {
    // .select() mostra se a política deixou atualizar (senão o UPDATE passa em silêncio)
    const { data, error } = await supabase.from('post_reactions')
      .update({ reaction: next }).eq('post_id', postId).eq('user_id', userId).select('post_id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Não foi possível trocar a reação.');
  }
}

export async function reactOptimistic(post, picked, userId, apply) {
  const prev = post.userReaction ?? null;
  const next = nextReaction(prev, picked);
  apply(p => ({ ...p, ...applyReaction(p, next) }));
  try {
    await persistReaction({ postId: post.id, userId, prev, next });
  } catch (err) {
    console.warn('reaction:', err.message);
    Alert.alert('Não foi possível reagir', err.message ?? 'Tente novamente em instantes.');
    apply(p => ({ ...p, userReaction: post.userReaction, reactions: post.reactions }));
  }
}

// ── Estado do usuário nos posts carregados ────────────────────────────────────

// Anota em cada refeição a receita ligada (linked): embed de posts em posts é ambíguo no PostgREST
async function withLinkedRecipes(posts) {
  const ids = [...new Set(posts.map(p => p.recipe_post_id).filter(Boolean))];
  if (ids.length === 0) return posts;
  const { data } = await supabase.from('posts').select('id, recipe, profiles ( username )').in('id', ids);
  const byId = new Map((data ?? []).map(r => [r.id, r]));
  return posts.map(p => (p.recipe_post_id ? { ...p, linked: byId.get(p.recipe_post_id) ?? null } : p));
}

// Anota userLiked (curtida) e userReaction (reação) em cada post, em duas consultas
export async function withUserState(input, userId) {
  const posts = await withLinkedRecipes(input);
  if (!userId || posts.length === 0) {
    return posts.map(p => ({ ...p, userLiked: false, userReaction: null }));
  }
  const ids = posts.map(p => p.id);
  const [likes, reactions] = await Promise.all([
    supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', ids),
    supabase.from('post_reactions').select('post_id, reaction').eq('user_id', userId).in('post_id', ids),
  ]);
  const liked = new Set((likes.data ?? []).map(l => l.post_id));
  const reacted = new Map((reactions.data ?? []).map(r => [r.post_id, r.reaction]));
  return posts.map(p => ({ ...p, userLiked: liked.has(p.id), userReaction: reacted.get(p.id) ?? null }));
}
