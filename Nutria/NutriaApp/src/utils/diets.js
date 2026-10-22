// src/utils/diets.js
//
// Dietas e restrições do perfil alimentar (profiles.diets) e as dietas que um post atende
// (posts.diets). Os `key` são os mesmos aceitos pela função is_valid_diets da migration 0018.
//
// A marcação no post é declaratória: quem posta diz que a refeição atende, o app não verifica.

import { supabase } from '../../supabase';

export const DIETS = [
  { key: 'vegana',       label: 'Vegana',                         badge: 'Vegano',       icon: 'leaf-outline',        color: '#4CAF50' },
  { key: 'vegetariana',  label: 'Vegetariana',                    badge: 'Vegetariano',  icon: 'nutrition-outline',   color: '#7CB342' },
  { key: 'sem_gluten',   label: 'Sem glúten',                     badge: 'Sem glúten',   icon: 'ban-outline',         color: '#E5B53B' },
  { key: 'sem_lactose',  label: 'Sem lactose',                    badge: 'Sem lactose',  icon: 'water-outline',       color: '#3E91D6' },
  { key: 'baixo_sodio',  label: 'Baixo sódio (hipertensão)',      badge: 'Baixo sódio',  icon: 'heart-outline',       color: '#E8505B' },
  { key: 'baixo_acucar', label: 'Baixo açúcar (diabetes)',        badge: 'Baixo açúcar', icon: 'medkit-outline',      color: '#9C6ADE' },
];

export const getDiet = (key) => DIETS.find(d => d.key === key) ?? null;

// Só chaves válidas, sem repetir, na ordem da lista
export function normalizeDiets(list) {
  if (!Array.isArray(list)) return [];
  const set = new Set(list);
  return DIETS.filter(d => set.has(d.key)).map(d => d.key);
}

// ── Alergias (privadas: tabela profile_health, só a própria pessoa lê) ─────────

export const MAX_ALLERGIES = 20;
export const MAX_ALLERGY_LENGTH = 40;

export function normalizeAllergy(text) {
  return String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_ALLERGY_LENGTH);
}

export async function fetchAllergies(userId) {
  if (!userId) return [];
  const { data } = await supabase.from('profile_health').select('allergies').eq('user_id', userId).maybeSingle();
  return data?.allergies ?? [];
}

// Retorna o erro (ou null) para a tela avisar
export async function saveAllergies(userId, allergies) {
  const { error } = await supabase.from('profile_health')
    .upsert({ user_id: userId, allergies, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  return error ?? null;
}

export async function deleteAllergies(userId) {
  const { error } = await supabase.from('profile_health').delete().eq('user_id', userId);
  return error ?? null;
}
