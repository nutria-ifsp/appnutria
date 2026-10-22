// src/utils/streaks.js
//
// Constantes e ajudantes da ofensiva. A lógica (congelamento, recorde, marcos) mora no banco
// (migration 0023); aqui ficam só os textos dos marcos e o calendário.

// Marcos de ofensiva: iguais aos da tabela streak_milestones
export const MILESTONES = [
  { days: 3,   name: 'Começando bem',        emoji: '🌱' },
  { days: 7,   name: 'Uma semana inteira',   emoji: '🔥' },
  { days: 30,  name: 'Um mês de constância', emoji: '🏅' },
  { days: 100, name: 'Cem dias!',            emoji: '👑' },
];

export const getMilestone = (days) => MILESTONES.find(m => m.days === Number(days)) ?? null;

// Máximo de congelamentos guardados (1 novo por semana)
export const MAX_FREEZES = 2;

// Fuso do celular (IANA, ex.: "America/Sao_Paulo")
export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

const pad = (n) => String(n).padStart(2, '0');

// "YYYY-MM-DD" no horário do aparelho
export const toDayStr = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

// Células do calendário de um mês (semana começando no domingo): null = espaço vazio
export function monthCells(year, month) {
  const first = new Date(year, month, 1).getDay();
  const total = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: first }, () => null);
  for (let d = 1; d <= total; d++) cells.push({ day: d, key: `${year}-${pad(month + 1)}-${pad(d)}` });
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
