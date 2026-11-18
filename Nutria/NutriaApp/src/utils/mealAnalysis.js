// src/utils/mealAnalysis.js
//
// Funções de apoio para a análise nutricional de refeições feita por IA.
// Aqui ficam as contas e conversões (sem tela, sem rede), para os componentes
// ficarem mais simples e para você conseguir testar a lógica isoladamente.
//
// Formato de um item NA TELA (o que o componente MealAnalysisPanel guarda):
//   {
//     key,            // identificador estável, usado como key do React
//     name,           // nome confirmado do alimento (o que a IA usou no cálculo)
//     quantity,       // quantidade confirmada (ex.: "150g")
//     nutrition,      // { calories_kcal, carbs_g, protein_g, fat_g } ou null
//     recognized,     // false = a IA não conseguiu identificar isso como alimento
//     reason,         // motivo, quando recognized = false
//     confidence,     // 'alta' | 'média' | 'baixa' (só vem da análise por foto)
//     edited,         // true se a pessoa corrigiu e o item foi recalculado
//     draftName,      // texto digitado no campo de edição (ainda não calculado)
//     draftQuantity,
//     dirty,          // true = editado e AINDA NÃO recalculado
//   }

import { supabase } from '../../supabase';
import { normalizeGroups } from './foodGroups';
import { normalizeDiets } from './diets';

let keyCounter = 0;
const nextKey = () => `item-${Date.now()}-${keyCounter++}`;

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const round1 = (v) => Math.round(v * 10) / 10;

// Converte a resposta da função analyze-meal em itens de tela.
export function itemsFromAnalysis(analysis) {
  const list = Array.isArray(analysis?.items) ? analysis.items : [];
  return list.map((it) => {
    const recognized = it.recognized !== false && !!it.estimated_nutrition;
    return {
      key: nextKey(),
      name: it.name ?? '',
      quantity: it.estimated_quantity ?? '',
      nutrition: recognized ? it.estimated_nutrition : null,
      recognized,
      reason: recognized ? null : (it.unrecognized_reason ?? 'Não foi possível identificar este item.'),
      confidence: it.confidence ?? null,
      edited: false,
      draftName: it.name ?? '',
      draftQuantity: it.estimated_quantity ?? '',
      dirty: false,
    };
  });
}

// Monta o texto que vai para a função reanalyze-item, ex.: "200g de arroz integral".
export function buildItemText(name, quantity) {
  const n = (name ?? '').trim();
  const q = (quantity ?? '').trim();
  return q ? `${q} de ${n}` : n;
}

// Soma calorias e macros dos itens que valem para o total:
// reconhecidos, com números, e que NÃO estão pendentes de recálculo.
export function sumNutrition(items) {
  const total = { calories_kcal: 0, carbs_g: 0, protein_g: 0, fat_g: 0 };
  for (const it of items) {
    if (!it.recognized || it.dirty || !it.nutrition) continue;
    total.calories_kcal += num(it.nutrition.calories_kcal);
    total.carbs_g += num(it.nutrition.carbs_g);
    total.protein_g += num(it.nutrition.protein_g);
    total.fat_g += num(it.nutrition.fat_g);
  }
  return {
    calories_kcal: Math.round(total.calories_kcal),
    carbs_g: round1(total.carbs_g),
    protein_g: round1(total.protein_g),
    fat_g: round1(total.fat_g),
  };
}

// Itens que vão para a coluna jsonb "items" da tabela meal_analyses.
// Só entram os reconhecidos e já calculados (itens com erro ou pendentes ficam de fora).
export function toStoredItems(items) {
  return items
    .filter((it) => it.recognized && !it.dirty && it.nutrition)
    .map((it) => ({
      name: it.name,
      estimated_quantity: it.quantity,
      confidence: it.confidence,
      edited: !!it.edited,
      estimated_nutrition: it.nutrition,
    }));
}

// Há algum item que a pessoa editou e ainda não recalculou?
export const hasPendingItems = (items) => items.some((it) => it.dirty);

// Um item "em branco" para a pessoa ADICIONAR um alimento que a IA esqueceu.
// Nasce em modo de edição, ainda sem valores nutricionais (nutrition = null); só entra no total
// depois de preencher o nome e tocar em "Recalcular".
export function newEmptyItem() {
  return {
    key: nextKey(),
    name: '',
    quantity: '',
    nutrition: null,
    recognized: true,
    reason: null,
    confidence: null,
    edited: true,
    draftName: '',
    draftQuantity: '',
    dirty: false,
    editing: true,
    isNew: true,
  };
}

// Pega, da resposta da IA, os grupos alimentares e as dietas sugeridos para o post.
// Só chaves válidas (normalizeGroups/normalizeDiets descartam qualquer outra coisa).
export function extractTags(analysis) {
  return {
    foodGroups: normalizeGroups(analysis?.food_groups),
    diets: normalizeDiets(analysis?.diets),
  };
}

// Grava a análise no banco, ligada ao post recém-criado.
// A tabela meal_analyses tem RLS: só o dono (user_id) consegue inserir e ler.
export async function saveMealAnalysis({ postId, userId, items }) {
  const stored = toStoredItems(items);
  if (stored.length === 0) return; // nada válido para guardar
  const total = sumNutrition(items);

  const { error } = await supabase.from('meal_analyses').insert({
    post_id: postId,
    user_id: userId,
    calories_kcal: total.calories_kcal,
    carbs_g: total.carbs_g,
    protein_g: total.protein_g,
    fat_g: total.fat_g,
    items: stored,
    is_estimate: true,
  });
  if (error) throw error;
}
