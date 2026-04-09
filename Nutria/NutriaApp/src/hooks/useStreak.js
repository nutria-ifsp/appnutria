// src/hooks/useStreak.js
//
// Lógica de ofensiva (streak) — chamado após cada post bem-sucedido.
//
// Regras de negócio:
//   - 1º post do dia em sequência → streak + 1
//   - Quebra de 1+ dias sem postar → reseta para 1
//   - Mais de um post no mesmo dia → não altera streak
//
// Precisamos da data do último post do usuário.
// Buscamos o post mais recente antes do atual para comparar datas.

import { supabase } from '../../supabase';

/**
 * Calcula e persiste o novo streak após um post ser criado.
 * @param {string} userId
 * @param {string} currentStreak - streak atual do perfil
 * @returns {number} novo valor do streak
 */
export async function processStreak(userId, currentStreak) {
  try {
    // Busca os 2 posts mais recentes do usuário (o atual acabou de ser inserido,
    // então o "anterior" é o segundo mais recente)
    const { data: recentPosts, error } = await supabase
      .from('posts')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(2);

    if (error) throw error;

    const today = toDateOnly(new Date());
    let newStreak = 1; // padrão: primeiro post ou reset

    if (recentPosts.length >= 2) {
      const lastPostDate = toDateOnly(new Date(recentPosts[1].created_at));
      const diffDays     = daysBetween(lastPostDate, today);

      if (diffDays === 0) {
        // Já postou hoje antes → não altera streak
        return currentStreak;
      } else if (diffDays === 1) {
        // Post consecutivo → incrementa
        newStreak = (currentStreak ?? 0) + 1;
      } else {
        // Quebrou a sequência → reseta para 1
        newStreak = 1;
      }
    }
    // Se só tem 1 post (o atual), é o primeiro post do usuário → streak = 1

    // Persiste no banco
    await supabase
      .from('profiles')
      .update({ streak: newStreak })
      .eq('id', userId);

    return newStreak;
  } catch (err) {
    console.warn('useStreak.processStreak:', err.message);
    return currentStreak ?? 0;
  }
}

// ── Helpers de data ───────────────────────────────────────────────────────────
// Retorna 'YYYY-MM-DD' no fuso local — evita bugs de timezone
function toDateOnly(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function daysBetween(dateStrA, dateStrB) {
  const msPerDay = 1000 * 60 * 60 * 24;
  const a = new Date(dateStrA).getTime();
  const b = new Date(dateStrB).getTime();
  return Math.round(Math.abs(b - a) / msPerDay);
}
