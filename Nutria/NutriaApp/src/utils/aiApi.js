// src/utils/aiApi.js
//
// Camada única de chamadas às Edge Functions de IA do Nutria (Supabase).
// Nenhuma tela chama supabase.functions.invoke direto: todas passam por aqui.
// Vantagens: o tratamento de erro fica num lugar só, e se um nome de função
// mudar, você corrige em um arquivo.
//
// Importante: o supabase-js já envia automaticamente o token do usuário logado
// em cada chamada — por isso as funções sabem "quem" está pedindo.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../supabase';

// Erro de IA com informações extras:
//   message → texto amigável, pronto para mostrar à pessoa
//   code    → tipo da falha (ai_busy, ai_key, ai_model, ai_unavailable, ai_format,
//             quota, network, not_deployed, auth, unknown...)
//   detail  → texto técnico (só para diagnóstico; a tela de erro o mostra apenas em
//             desenvolvimento, no Expo Go)
export class AIError extends Error {
  constructor(message, { code = 'unknown', detail = '', status = null } = {}) {
    super(message);
    this.name = 'AIError';
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}

// Chama uma função e devolve os dados, ou lança um AIError.
async function callFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;

  // Mensagens padrão por tipo de falha
  let message = 'Não foi possível concluir a operação. Tente novamente.';
  let code = 'unknown';
  let detail = error.message ?? '';
  let status = null;

  if (error.name === 'FunctionsFetchError' || error.name === 'FunctionsRelayError') {
    // O pedido nem chegou à função: sem internet, ou a função não existe/não foi publicada.
    message = 'Não conseguimos falar com o servidor. Verifique sua conexão e tente de novo.';
    code = 'network';
  } else if (error.name === 'FunctionsHttpError') {
    // A função respondeu com erro (401, 404, 429, 500...). A explicação vem no corpo da resposta.
    const res = error.context;
    status = res?.status ?? null;
    try {
      const payload = await res.json();
      if (payload?.error) message = payload.error;          // mensagem das nossas funções
      if (payload?.code && typeof payload.code === 'string') code = payload.code;
      if (payload?.detail) detail = payload.detail;
      else if (payload?.message) detail = payload.message;  // formato do próprio Supabase
    } catch { /* corpo ilegível: mantém as mensagens padrão */ }

    if (status === 404) {
      code = 'not_deployed';
      message = 'Este recurso de IA ainda não está disponível no servidor.';
      detail = detail || `A função "${name}" não foi encontrada (não foi publicada?).`;
    } else if (status === 401) {
      code = 'auth';
      message = 'Sua sessão expirou. Saia da conta e entre de novo.';
    } else if (status === 429 && code === 'unknown') {
      code = 'quota';
    }
  }

  throw new AIError(message, { code, detail, status });
}

// ── Análise de refeição ─────────────────────────────────────────────────────

// Envia a foto (base64) e recebe os alimentos identificados + calorias/macros
// + grupos alimentares e dietas sugeridos.
export function analyzeMeal(imageBase64, mimeType = 'image/jpeg') {
  return callFunction('analyze-meal', { imageBase64, mimeType });
}

// Recalcula só os itens editados pelo usuário (só texto, sem imagem).
// `texts` é uma lista, ex.: ['200g de arroz integral', '1 fatia de pão']
// A resposta traz { items: [{ input_index, ... }] } na mesma ordem.
export function reanalyzeItems(texts) {
  return callFunction('reanalyze-item', { items: texts });
}

// ── Dashboard ───────────────────────────────────────────────────────────────

// month no formato 'AAAA-MM' (opcional; sem ele, o mês atual).
export function getDashboardReport(month) {
  return callFunction('dashboard-report', month ? { month } : {});
}

// ── Sugestões ───────────────────────────────────────────────────────────────

// Sugestões de UMA refeição: 'cafe_da_manha' | 'almoco' | 'lanche_da_tarde' |
// 'jantar' | 'lanche_da_noite'. O app chama uma vez por refeição.
export function suggestMealSection(mealTime) {
  return callFunction('suggest-meals', { meal_time: mealTime });
}

// ── Foto da receita (banco de imagens Pexels, via função recipe-image) ──────

// Devolve { url, thumb, photographer, photographer_url, pexels_url, alt } ou null.
// Nunca lança erro: sem foto, o cartão da receita simplesmente aparece sem imagem.
// O resultado fica guardado no celular (por frase), para não gastar a cota do Pexels
// toda vez que a pessoa abrir a mesma receita.
export async function getRecipeImage(query) {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return null;
  const cacheKey = `nutria:recipeimg:${q}`;
  try {
    const cached = await AsyncStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch { /* sem cache */ }

  try {
    const result = await callFunction('recipe-image', { query: q });
    if (!result?.url) return null;
    AsyncStorage.setItem(cacheKey, JSON.stringify(result)).catch(() => {});
    return result;
  } catch {
    return null;
  }
}

// ── Despensa ────────────────────────────────────────────────────────────────

// Foto da geladeira/despensa. A função JÁ grava os itens na tabela pantry_items.
export function analyzePantryPhoto(imageBase64, mimeType = 'image/jpeg') {
  return callFunction('analyze-pantry-photo', { imageBase64, mimeType });
}

// Texto livre ("2kg de arroz, 1 dúzia de ovos"). A função separa, categoriza e
// grava em pantry_items. `source` = 'texto' (campo livre) ou 'manual' (formulário).
export function parsePantryText(text, source = 'texto') {
  return callFunction('parse-pantry-text', { text, source });
}
