// src/utils/weekKey.js
//
// Chave da semana (segunda a domingo) usada em weekly_goal_results.week_start.

import { startOfWeek } from './foodGroups';

const pad = (n) => String(n).padStart(2, '0');

// Segunda-feira da semana de `date`, como "2026-10-19" (horário do aparelho)
export function weekKey(date = new Date()) {
  const d = startOfWeek(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
