// src/utils/foodGroups.js
//
// Grupos alimentares do "prato equilibrado" (coluna posts.food_groups). Os `key` são os
// mesmos aceitos pelo check da migration 0012.
//
// O ultraprocessado é exibido de forma NEUTRA: tem cor e rótulo como os demais, mas não
// conta como "ponto" nem como "ponto negativo" — fica fora da meta da semana.

export const FOOD_GROUPS = [
  { key: 'vegetais',        label: 'Vegetais e legumes', short: 'Vegetais',        color: '#4CAF50', icon: 'leaf-outline' },
  { key: 'frutas',          label: 'Frutas',             short: 'Frutas',          color: '#E8505B', icon: 'nutrition-outline' },
  { key: 'proteina',        label: 'Proteína',           short: 'Proteína',        color: '#E07A3F', icon: 'egg-outline' },
  { key: 'carboidrato',     label: 'Carboidrato',        short: 'Carboidrato',     color: '#E5B53B', icon: 'pizza-outline' },
  { key: 'gordura_boa',     label: 'Gordura boa',        short: 'Gordura boa',     color: '#2E9E8F', icon: 'water-outline' },
  { key: 'ultraprocessado', label: 'Ultraprocessado',    short: 'Ultraprocessado', color: '#9AA0A6', icon: 'cube-outline' },
];

// Grupos que entram na meta de variedade da semana (todos, menos o ultraprocessado)
export const GOAL_GROUPS = FOOD_GROUPS.filter(g => g.key !== 'ultraprocessado');

export const getFoodGroup = (key) => FOOD_GROUPS.find(g => g.key === key) ?? null;

// Mantém só chaves válidas, sem repetir, na ordem canônica (a ordem do prato)
export function normalizeGroups(list) {
  if (!Array.isArray(list)) return [];
  const set = new Set(list);
  return FOOD_GROUPS.filter(g => set.has(g.key)).map(g => g.key);
}

// Segunda-feira 00:00 (horário local) da semana de `date`
export function startOfWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const sinceMonday = (d.getDay() + 6) % 7;   // domingo=0 → 6, segunda=1 → 0
  d.setDate(d.getDate() - sinceMonday);
  return d;
}

// Progresso da semana a partir dos posts ({ created_at, food_groups }):
//   { reached: ['vegetais', ...], total: 5, done: boolean }
// Só posts desde a segunda-feira contam; o ultraprocessado não conta.
export function weeklyProgress(posts, now = new Date()) {
  const from = startOfWeek(now).getTime();
  const reached = new Set();
  for (const p of posts ?? []) {
    if (!p?.created_at || new Date(p.created_at).getTime() < from) continue;
    for (const g of normalizeGroups(p.food_groups)) {
      if (g !== 'ultraprocessado') reached.add(g);
    }
  }
  const keys = GOAL_GROUPS.filter(g => reached.has(g.key)).map(g => g.key);
  return { reached: keys, total: GOAL_GROUPS.length, done: keys.length === GOAL_GROUPS.length };
}
