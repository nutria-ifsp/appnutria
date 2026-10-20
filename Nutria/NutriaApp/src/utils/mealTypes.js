// src/utils/mealTypes.js
//
// Tipos de refeição de um post (coluna posts.meal_type). Os valores `key` são os
// mesmos do check constraint da migration 0007.

export const MEAL_TYPES = [
  { key: 'cafe_da_manha', label: 'Café da manhã', icon: 'cafe-outline' },
  { key: 'almoco',        label: 'Almoço',        icon: 'restaurant-outline' },
  { key: 'lanche',        label: 'Lanche',        icon: 'nutrition-outline' },
  { key: 'jantar',        label: 'Jantar',        icon: 'moon-outline' },
  { key: 'outro',         label: 'Outro',         icon: 'ellipsis-horizontal-circle-outline' },
];

export const getMealType = (key) => MEAL_TYPES.find(m => m.key === key) ?? null;

// Sugestão pelo horário do aparelho. Na madrugada não sugere nada (a pessoa escolhe).
export function suggestMealType(date = new Date()) {
  const h = date.getHours();
  if (h >= 5  && h < 10) return 'cafe_da_manha';
  if (h >= 11 && h < 15) return 'almoco';
  if (h >= 15 && h < 18) return 'lanche';
  if (h >= 18 && h < 22) return 'jantar';
  return null;
}
