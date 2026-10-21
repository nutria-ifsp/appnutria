// src/utils/postTypes.js
//
// Tipos de post (coluna posts.post_type): "meal" (refeição) e "recipe" (receita). A receita
// guarda seus dados em posts.recipe (jsonb): { title, time_minutes?, servings?, ingredients[], steps[] }.
// Os limites são os mesmos da função is_valid_recipe da migration 0019.

export const POST_TYPES = [
  { key: 'meal',   label: 'Refeição', plural: 'Refeições', icon: 'restaurant-outline' },
  { key: 'recipe', label: 'Receita',  plural: 'Receitas',  icon: 'book-outline' },
];

export const RECIPE_LIMITS = {
  title: 80,
  ingredients: 30,
  ingredientLength: 120,
  steps: 20,
  stepLength: 500,
  maxMinutes: 1440,
  maxServings: 100,
};

export const isRecipe = (post) => post?.post_type === 'recipe' && !!post?.recipe;

// Rascunho da receita nos campos de texto da tela (ingredientes e passos: uma linha cada)
export const emptyRecipeDraft = () => ({ title: '', time: '', servings: '', ingredients: '', steps: '' });

export function draftFromRecipe(recipe) {
  return {
    title: recipe?.title ?? '',
    time: recipe?.time_minutes ? String(recipe.time_minutes) : '',
    servings: recipe?.servings ? String(recipe.servings) : '',
    ingredients: (recipe?.ingredients ?? []).join('\n'),
    steps: (recipe?.steps ?? []).join('\n'),
  };
}

// Texto de várias linhas → lista (sem linhas vazias, sem marcador "-", "•" ou "1." no começo)
export function parseLines(text, maxItems, maxLength) {
  return String(text ?? '')
    .split('\n')
    .map(line => line.trim().replace(/^(?:[-•*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map(line => line.slice(0, maxLength))
    .slice(0, maxItems);
}

const toInt = (text, max) => {
  const n = parseInt(String(text ?? '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : null;
};

// Retorna a mensagem do que falta, ou null se o rascunho está válido
export function validateRecipeDraft(draft) {
  if (!String(draft.title ?? '').trim()) return 'Dê um título para a receita.';
  if (parseLines(draft.ingredients, RECIPE_LIMITS.ingredients, RECIPE_LIMITS.ingredientLength).length === 0) {
    return 'Liste ao menos um ingrediente (um por linha).';
  }
  if (parseLines(draft.steps, RECIPE_LIMITS.steps, RECIPE_LIMITS.stepLength).length === 0) {
    return 'Escreva ao menos um passo do modo de preparo (um por linha).';
  }
  return null;
}

// Rascunho → objeto salvo em posts.recipe
export function recipePayload(draft) {
  const payload = {
    title: String(draft.title).trim().slice(0, RECIPE_LIMITS.title),
    ingredients: parseLines(draft.ingredients, RECIPE_LIMITS.ingredients, RECIPE_LIMITS.ingredientLength),
    steps: parseLines(draft.steps, RECIPE_LIMITS.steps, RECIPE_LIMITS.stepLength),
  };
  const time = toInt(draft.time, RECIPE_LIMITS.maxMinutes);
  const servings = toInt(draft.servings, RECIPE_LIMITS.maxServings);
  if (time) payload.time_minutes = time;
  if (servings) payload.servings = servings;
  return payload;
}

// "45 min" / "1 h 30" e "4 porções"
export function formatMinutes(minutes) {
  if (!minutes) return null;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}
export const formatServings = (n) => (n ? `${n} ${n === 1 ? 'porção' : 'porções'}` : null);
