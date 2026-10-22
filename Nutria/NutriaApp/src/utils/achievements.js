// src/utils/achievements.js
//
// Conquistas (badges): cada semana com a meta concluída rende uma badge, de acordo com o tipo da
// meta (tabela weekly_goal_results). Sem receita nem números de propósito: a badge é só o selo.

export const GOLD = '#D9A441';

export const ACHIEVEMENTS = {
  variety:     { key: 'variety',     name: 'Prato variado', emoji: '🥗', text: 'completou todos os grupos alimentares na semana' },
  consistency: { key: 'consistency', name: 'Constância',    emoji: '📅', text: 'postou em 5 dias diferentes na semana' },
  full_day:    { key: 'full_day',    name: 'Dia completo',  emoji: '🍽️', text: 'registrou todas as refeições do dia na semana' },
  encourage:   { key: 'encourage',   name: 'Incentivador',  emoji: '💚', text: 'incentivou 5 posts de outras pessoas na semana' },
};

export const achievementFor = (goal) => ACHIEVEMENTS[goal] ?? ACHIEVEMENTS.variety;

// "2026-10-19" → "19/10"
export const shortWeek = (key) => key.split('-').reverse().join('/').slice(0, 5);

export const weekLabel = (key) => `Semana de ${shortWeek(key)}`;

// Texto que acompanha a badge quando compartilhada fora do app
export function achievementShareMessage(result, username) {
  const a = achievementFor(result.goal);
  const who = username ? `@${username} ` : 'Eu ';
  return `${a.emoji} ${who}conquistou a badge "${a.name}" no Nutria! (${weekLabel(result.week_start)})\n`
    + 'https://nutria-ifsp.github.io/website/';
}
