// src/utils/recipes.js
//
// Receitas da estante de metas. Cada semana tem uma receita (a mesma para todo mundo, escolhida
// pela data da semana); conforme a meta avança, os 5 ingredientes de destaque aparecem no prato.
// Meta concluída = receita completa, com modo de preparo, guardada na estante.
//
// Sem calorias, nem números de nutrição, de propósito: o app não incentiva contagem.

import { startOfWeek } from './foodGroups';

export const RECIPES = [
  {
    id: 'salada-colorida', name: 'Salada colorida de grão-de-bico', emoji: '🥗', time: '15 min', servings: '2 porções',
    highlights: [
      { emoji: '🥬', name: 'Folhas verdes' }, { emoji: '🍅', name: 'Tomate' }, { emoji: '🥕', name: 'Cenoura' },
      { emoji: '🫘', name: 'Grão-de-bico' }, { emoji: '🫒', name: 'Azeite' },
    ],
    ingredients: ['2 xícaras de folhas verdes', '1 tomate', '1 cenoura ralada', '1 xícara de grão-de-bico cozido', 'Azeite, limão e sal a gosto'],
    steps: ['Lave e rasgue as folhas.', 'Corte o tomate e rale a cenoura.', 'Misture tudo com o grão-de-bico.', 'Tempere com azeite, limão e sal e sirva na hora.'],
  },
  {
    id: 'omelete-legumes', name: 'Omelete de legumes', emoji: '🍳', time: '15 min', servings: '1 porção',
    highlights: [
      { emoji: '🥚', name: 'Ovos' }, { emoji: '🥦', name: 'Brócolis' }, { emoji: '🍅', name: 'Tomate' },
      { emoji: '🧅', name: 'Cebola' }, { emoji: '🧀', name: 'Queijo' },
    ],
    ingredients: ['2 ovos', '½ xícara de brócolis picado', '½ tomate em cubos', '2 colheres de cebola picada', 'Queijo ralado e sal a gosto'],
    steps: ['Refogue a cebola e o brócolis por 3 minutos.', 'Bata os ovos com sal e despeje na frigideira.', 'Adicione o tomate e o queijo.', 'Dobre quando firmar e sirva.'],
  },
  {
    id: 'bowl-frango', name: 'Bowl de frango com legumes', emoji: '🍲', time: '30 min', servings: '2 porções',
    highlights: [
      { emoji: '🍗', name: 'Frango' }, { emoji: '🍚', name: 'Arroz integral' }, { emoji: '🥕', name: 'Cenoura' },
      { emoji: '🥦', name: 'Brócolis' }, { emoji: '🍋', name: 'Limão' },
    ],
    ingredients: ['1 filé de frango', '1 xícara de arroz integral cozido', '1 cenoura', '1 xícara de brócolis', 'Limão, alho e sal a gosto'],
    steps: ['Tempere o frango com limão, alho e sal.', 'Grelhe até dourar e corte em tiras.', 'Cozinhe a cenoura e o brócolis no vapor.', 'Monte o bowl com o arroz, os legumes e o frango.'],
  },
  {
    id: 'panqueca-banana', name: 'Panqueca de banana e aveia', emoji: '🥞', time: '15 min', servings: '2 porções',
    highlights: [
      { emoji: '🍌', name: 'Banana' }, { emoji: '🥚', name: 'Ovo' }, { emoji: '🌾', name: 'Aveia' },
      { emoji: '🍓', name: 'Morangos' }, { emoji: '🍯', name: 'Mel' },
    ],
    ingredients: ['1 banana madura', '1 ovo', '3 colheres de aveia', 'Morangos para servir', 'Um fio de mel (opcional)'],
    steps: ['Amasse a banana e misture com o ovo e a aveia.', 'Coloque colheradas numa frigideira antiaderente.', 'Doure dos dois lados.', 'Sirva com morangos e um fio de mel.'],
  },
  {
    id: 'sopa-abobora', name: 'Sopa de abóbora com gengibre', emoji: '🥣', time: '30 min', servings: '3 porções',
    highlights: [
      { emoji: '🎃', name: 'Abóbora' }, { emoji: '🧅', name: 'Cebola' }, { emoji: '🧄', name: 'Alho' },
      { emoji: '🫚', name: 'Gengibre' }, { emoji: '🌿', name: 'Salsinha' },
    ],
    ingredients: ['3 xícaras de abóbora em cubos', '½ cebola', '1 dente de alho', '1 pedaço pequeno de gengibre', 'Salsinha e sal a gosto'],
    steps: ['Refogue a cebola, o alho e o gengibre.', 'Junte a abóbora e cubra com água.', 'Cozinhe até a abóbora ficar macia.', 'Bata no liquidificador, ajuste o sal e finalize com salsinha.'],
  },
  {
    id: 'arroz-feijao-couve', name: 'Arroz, feijão e couve refogada', emoji: '🍛', time: '25 min', servings: '2 porções',
    highlights: [
      { emoji: '🍚', name: 'Arroz' }, { emoji: '🫘', name: 'Feijão' }, { emoji: '🥬', name: 'Couve' },
      { emoji: '🧄', name: 'Alho' }, { emoji: '🍊', name: 'Laranja' },
    ],
    ingredients: ['1 xícara de arroz cozido', '1 concha de feijão', '3 folhas de couve', '1 dente de alho', '1 laranja para a sobremesa'],
    steps: ['Fatie a couve bem fininha.', 'Refogue o alho e junte a couve por 2 minutos.', 'Monte o prato com o arroz, o feijão e a couve.', 'Sirva com a laranja de sobremesa.'],
  },
  {
    id: 'salada-frutas', name: 'Salada de frutas com iogurte', emoji: '🍨', time: '10 min', servings: '2 porções',
    highlights: [
      { emoji: '🍓', name: 'Morango' }, { emoji: '🍌', name: 'Banana' }, { emoji: '🍇', name: 'Uva' },
      { emoji: '🥭', name: 'Manga' }, { emoji: '🥛', name: 'Iogurte natural' },
    ],
    ingredients: ['1 xícara de morangos', '1 banana', '1 cacho pequeno de uvas', '1 manga', 'Iogurte natural para cobrir'],
    steps: ['Lave e corte as frutas.', 'Misture tudo em uma tigela.', 'Cubra com iogurte natural.', 'Sirva gelada.'],
  },
  {
    id: 'tapioca-recheada', name: 'Tapioca de ovo e tomate', emoji: '🫓', time: '10 min', servings: '1 porção',
    highlights: [
      { emoji: '🥞', name: 'Goma de tapioca' }, { emoji: '🥚', name: 'Ovo' }, { emoji: '🍅', name: 'Tomate' },
      { emoji: '🧀', name: 'Queijo' }, { emoji: '🌿', name: 'Orégano' },
    ],
    ingredients: ['3 colheres de goma de tapioca', '1 ovo mexido', '½ tomate picado', 'Queijo e orégano a gosto'],
    steps: ['Espalhe a goma numa frigideira quente até formar a massa.', 'Coloque o ovo mexido, o tomate e o queijo.', 'Dobre ao meio.', 'Finalize com orégano.'],
  },
  {
    id: 'peixe-batata-doce', name: 'Peixe assado com batata-doce', emoji: '🐟', time: '35 min', servings: '2 porções',
    highlights: [
      { emoji: '🐟', name: 'Peixe' }, { emoji: '🍠', name: 'Batata-doce' }, { emoji: '🍋', name: 'Limão' },
      { emoji: '🌿', name: 'Ervas' }, { emoji: '🥦', name: 'Brócolis' },
    ],
    ingredients: ['2 filés de peixe', '1 batata-doce', '1 limão', 'Ervas frescas e sal', '1 xícara de brócolis'],
    steps: ['Corte a batata-doce em rodelas e leve ao forno por 15 minutos.', 'Tempere o peixe com limão, ervas e sal.', 'Junte o peixe e o brócolis na assadeira.', 'Asse por mais 15 minutos.'],
  },
  {
    id: 'wrap-frango', name: 'Wrap de frango com abacate', emoji: '🌯', time: '15 min', servings: '1 porção',
    highlights: [
      { emoji: '🫓', name: 'Tortilla integral' }, { emoji: '🍗', name: 'Frango' }, { emoji: '🥬', name: 'Alface' },
      { emoji: '🥕', name: 'Cenoura' }, { emoji: '🥑', name: 'Abacate' },
    ],
    ingredients: ['1 tortilla integral', 'Frango desfiado', 'Folhas de alface', 'Cenoura ralada', '¼ de abacate amassado'],
    steps: ['Espalhe o abacate amassado na tortilla.', 'Coloque a alface, a cenoura e o frango.', 'Enrole bem apertado.', 'Corte ao meio e sirva.'],
  },
  {
    id: 'mingau-aveia', name: 'Mingau de aveia com frutas', emoji: '🥣', time: '10 min', servings: '1 porção',
    highlights: [
      { emoji: '🌾', name: 'Aveia' }, { emoji: '🥛', name: 'Leite' }, { emoji: '🍌', name: 'Banana' },
      { emoji: '🌰', name: 'Castanhas' }, { emoji: '🍎', name: 'Maçã' },
    ],
    ingredients: ['3 colheres de aveia', '1 xícara de leite', '1 banana', 'Castanhas picadas', '½ maçã em cubos e canela'],
    steps: ['Cozinhe a aveia no leite, mexendo, até engrossar.', 'Fatie a banana e a maçã.', 'Coloque as frutas por cima.', 'Finalize com castanhas e canela.'],
  },
  {
    id: 'berinjela-recheada', name: 'Berinjela recheada', emoji: '🍆', time: '40 min', servings: '2 porções',
    highlights: [
      { emoji: '🍆', name: 'Berinjela' }, { emoji: '🍅', name: 'Tomate' }, { emoji: '🧅', name: 'Cebola' },
      { emoji: '🥩', name: 'Carne moída' }, { emoji: '🧀', name: 'Queijo' },
    ],
    ingredients: ['1 berinjela grande', '½ xícara de carne moída', '1 tomate', '½ cebola', 'Queijo ralado e sal a gosto'],
    steps: ['Corte a berinjela ao meio e retire um pouco da polpa.', 'Refogue a cebola, a carne, o tomate e a polpa picada.', 'Recheie as metades e cubra com queijo.', 'Asse por 25 minutos.'],
  },
];

export const INGREDIENT_SLOTS = 5;

export const getRecipe = (id) => RECIPES.find(r => r.id === id) ?? null;

const pad = (n) => String(n).padStart(2, '0');

// Segunda-feira da semana de `date`, como "2026-10-19" (horário do aparelho)
export function weekKey(date = new Date()) {
  const d = startOfWeek(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Receita da semana: gira pela lista, uma por semana, igual para todo mundo
export function recipeForWeek(key = weekKey()) {
  const [y, m, d] = key.split('-').map(Number);
  const weeks = Math.floor(Date.UTC(y, m - 1, d) / (7 * 86400000));
  return RECIPES[weeks % RECIPES.length];
}

// Quantos dos 5 ingredientes já aparecem no prato, conforme o avanço da meta
export function revealedCount(reached, total) {
  if (total <= 0) return 0;
  if (reached >= total) return INGREDIENT_SLOTS;
  return Math.floor((reached / total) * INGREDIENT_SLOTS);
}
