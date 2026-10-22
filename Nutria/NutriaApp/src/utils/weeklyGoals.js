// src/utils/weeklyGoals.js
//
// Tipos de meta semanal (coluna profiles.weekly_goal). Cada meta é uma lista de "passos"
// (`items`); a meta fecha quando todos os passos estão cumpridos na semana (segunda a
// domingo). O progresso é sempre calculado a partir dos posts e interações da semana — por
// isso trocar de meta no meio da semana não perde nada.
//
// A Edge Function send-push-notification repete estas regras para avisar quando a meta fecha;
// ao mudar uma regra aqui, mude lá também.

import { supabase } from '../../supabase';
import { GOAL_GROUPS, normalizeGroups, startOfWeek } from './foodGroups';
import { MEAL_TYPES } from './mealTypes';

export const DEFAULT_GOAL = 'variety';

const PALETTE = ['#FE4A01', '#E5B53B', '#4CAF50', '#2E9E8F', '#E8505B'];
const numbered = (prefix, n, suffix) =>
  Array.from({ length: n }, (_, i) => ({ key: `${prefix}${i + 1}`, label: `${i + 1}º ${suffix}`, color: PALETTE[i % PALETTE.length] }));

const FULL_DAY_MEALS = MEAL_TYPES.filter(m => m.key !== 'outro');
const MEAL_COLORS = ['#E5B53B', '#E07A3F', '#4CAF50', '#2E9E8F'];

export const GOAL_TYPES = [
  {
    key: 'variety',
    title: 'Variedade no prato',
    icon: 'nutrition-outline',
    description: 'Complete os 5 grupos alimentares nos seus posts da semana.',
    help: 'A cada semana (de segunda a domingo), marque nos seus posts os grupos que tinha no prato. '
      + 'Ao completar os 5 grupos, a meta da semana é concluída. O ultraprocessado não conta a favor nem contra.',
    hint: 'Variedade no prato: marque os grupos nas suas refeições ao postar.',
    doneText: 'Você variou o prato em todos os grupos!',
    noneText: 'Nenhum grupo novo desta vez',
    unit: 'grupos',
    items: GOAL_GROUPS.map(g => ({ key: g.key, label: g.short, color: g.color })),
  },
  {
    key: 'consistency',
    title: 'Constância',
    icon: 'calendar-outline',
    description: 'Poste em 5 dias diferentes da semana.',
    help: 'Poste uma refeição em 5 dias diferentes da semana (de segunda a domingo). Vários posts no mesmo dia '
      + 'contam como um dia só.',
    hint: 'Constância: um post por dia já conta, não precisa postar várias vezes.',
    doneText: 'Você postou em 5 dias diferentes!',
    noneText: 'Esse dia já contava',
    unit: 'dias',
    items: numbered('d', 5, 'dia'),
  },
  {
    key: 'full_day',
    title: 'Dia completo',
    icon: 'restaurant-outline',
    description: 'Poste café da manhã, almoço, lanche e jantar na semana.',
    help: 'Ao postar, escolha o tipo da refeição. A meta fecha quando você tiver postado um café da manhã, um '
      + 'almoço, um lanche e um jantar na mesma semana (não precisam ser no mesmo dia).',
    hint: 'Dia completo: escolha o tipo da refeição ao postar.',
    doneText: 'Você registrou todas as refeições do dia!',
    noneText: 'Nenhuma refeição nova desta vez',
    unit: 'refeições',
    items: FULL_DAY_MEALS.map((m, i) => ({ key: m.key, label: m.label, color: MEAL_COLORS[i] })),
  },
  {
    key: 'encourage',
    title: 'Incentivar',
    icon: 'happy-outline',
    description: 'Curta, reaja ou comente em 5 posts de outras pessoas.',
    help: 'Curta, reaja ou comente em 5 posts diferentes de outras pessoas durante a semana. Vários toques no '
      + 'mesmo post contam como um só.',
    hint: 'Incentivar: um toque gentil nos posts de outras pessoas.',
    doneText: 'Você incentivou 5 posts esta semana!',
    noneText: '',
    unit: 'posts',
    items: numbered('e', 5, 'post'),
  },
];

export const getGoalType = (key) => GOAL_TYPES.find(g => g.key === key) ?? GOAL_TYPES[0];

// Dia (no horário do aparelho) em que o post foi feito, como "2026-10-20"
const dayOf = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// Chaves dos passos cumpridos. `posts`: posts da pessoa (com created_at, food_groups, meal_type);
// `encouraged`: quantos posts de outras pessoas ela incentivou na semana.
export function reachedKeys(goalKey, { posts = [], encouraged = 0 } = {}, now = new Date()) {
  const goal = getGoalType(goalKey);
  const from = startOfWeek(now).getTime();
  // Receitas e conquistas não contam: a meta semanal vale só para refeições
  const week = posts.filter(p => p?.created_at && (p.post_type ?? 'meal') === 'meal' && new Date(p.created_at).getTime() >= from);
  const keys = goal.items.map(i => i.key);

  switch (goal.key) {
    case 'variety': {
      const got = new Set();
      for (const p of week) for (const g of normalizeGroups(p.food_groups)) got.add(g);
      return keys.filter(k => got.has(k));
    }
    case 'consistency': {
      const days = new Set(week.map(p => dayOf(p.created_at)));
      return keys.slice(0, Math.min(days.size, keys.length));
    }
    case 'full_day': {
      const got = new Set(week.map(p => p.meal_type));
      return keys.filter(k => got.has(k));
    }
    case 'encourage':
      return keys.slice(0, Math.min(encouraged, keys.length));
    default:
      return [];
  }
}

export function goalProgress(goalKey, ctx, now = new Date()) {
  const goal = getGoalType(goalKey);
  const reached = reachedKeys(goal.key, ctx, now);
  return { goal, reached, total: goal.items.length, done: reached.length === goal.items.length };
}

// Posts de outras pessoas que a pessoa curtiu, reagiu ou comentou na semana (sem repetir)
export async function fetchEncouraged(userId, now = new Date()) {
  if (!userId) return 0;
  const since = startOfWeek(now).toISOString();
  const [likes, reacts, comments] = await Promise.all([
    supabase.from('likes').select('post_id').eq('user_id', userId).gte('created_at', since),
    supabase.from('post_reactions').select('post_id').eq('user_id', userId).gte('created_at', since),
    supabase.from('comments').select('post_id').eq('user_id', userId).gte('created_at', since),
  ]);
  const ids = new Set();
  for (const r of [likes, reacts, comments]) for (const row of r.data ?? []) ids.add(row.post_id);
  if (ids.size === 0) return 0;
  const { data: posts } = await supabase.from('posts').select('id, user_id').in('id', [...ids]);
  return (posts ?? []).filter(p => p.user_id !== userId).length;
}

// Progresso que um post novo acabou de causar (para o modal depois de publicar). `existing`: posts
// da semana já publicados; `post`: { food_groups, meal_type } do novo. Retorna null quando não há
// nada a mostrar (o post não mexeu na meta).
export function buildGoalProgress(goalKey, existing, post, now = new Date()) {
  const goal = getGoalType(goalKey);
  if (goal.key === 'encourage') return null;            // posts não mexem nessa meta

  const groups = normalizeGroups(post.food_groups).filter(g => g !== 'ultraprocessado');
  if (goal.key === 'variety' && groups.length === 0) return null;

  const before = reachedKeys(goal.key, { posts: existing }, now);
  const added = { created_at: now.toISOString(), food_groups: post.food_groups, meal_type: post.meal_type };
  const after = reachedKeys(goal.key, { posts: [...(existing ?? []), added] }, now);
  const newKeys = after.filter(k => !before.includes(k));
  if (goal.key !== 'variety' && newKeys.length === 0) return null;

  return {
    goalKey: goal.key,
    title: goal.title,
    items: goal.items,
    doneText: goal.doneText,
    noneText: goal.noneText,
    unit: goal.unit,
    before,
    after,
    newKeys,
    done: after.length === goal.items.length,
    alreadyDone: before.length === goal.items.length,
    nonce: now.getTime(),
  };
}
