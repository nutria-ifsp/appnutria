// src/utils/aiApi.js
//
// Camada única de chamadas às Edge Functions de IA do Nutria (Supabase).
// Nenhuma tela chama supabase.functions.invoke direto: todas passam por aqui.
// Vantagens: o tratamento de erro fica num lugar só, e se um nome de função
// mudar, você corrige em um arquivo.
//
// Importante: o supabase-js já envia automaticamente o token do usuário logado
// em cada chamada — por isso as funções sabem "quem" está pedindo.

import { supabase } from '../../supabase';

// Chama uma função e devolve os dados, ou lança um Error com mensagem legível.
async function callFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });

  if (error) {
    // Quando a função responde com status de erro (401, 500...), o supabase-js
    // entrega um erro "genérico"; a mensagem de verdade vem no corpo da resposta
    // (error.context). Tentamos lê-la para mostrar algo útil à pessoa.
    let message = 'Não foi possível concluir a operação. Tente novamente.';
    try {
      const payload = await error.context?.json?.();
      if (payload?.error) message = payload.error;
    } catch { /* mantém a mensagem padrão */ }
    throw new Error(message);
  }
  return data;
}

// ── Análise de refeição ─────────────────────────────────────────────────────

// Envia a foto (base64) e recebe os alimentos identificados + calorias/macros.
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

export function suggestMeals() {
  return callFunction('suggest-meals', {});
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
