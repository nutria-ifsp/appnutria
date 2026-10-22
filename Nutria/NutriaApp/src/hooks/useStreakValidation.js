// src/hooks/useStreakValidation.js
//
// Validação on-entry da ofensiva do usuário logado.
// A RPC get_corrected_streak acerta tudo no banco (migration 0023): usa um congelamento se faltou
// exatamente 1 dia, ou zera a sequência. Depois lemos os avisos pendentes para mostrar os popups:
//   - streak_reset_pending   → "Sequência perdida"
//   - streak_freeze_pending  → "Congelamento usado"
//   - streak_milestones.seen = false → popup do marco (3, 7, 30 ou 100 dias)
//
// Retorna:
//   validateStreak()        — chama a RPC e sincroniza o contexto
//   showStreakPopup         — true quando deve exibir o popup de perdida/congelamento
//   popupKind, freezesLeft  — qual popup ('lost' | 'freeze') e quantos congelamentos restam
//   dismissStreakPopup()    — limpa os avisos no banco e fecha o popup
//   milestone               — dias do marco novo (ou null)
//   dismissMilestone()      — marca os marcos como vistos e fecha o popup

import { useState, useCallback } from 'react';
import { supabase } from '../../supabase';
import { useUser } from '../context/UserContext';
import { fetchReceivedCheers } from '../utils/cheers';

export function useStreakValidation() {
  const { session, profile, setProfile } = useUser();
  const [popup, setPopup] = useState(null);          // { kind: 'lost' | 'freeze', freezesLeft }
  const [milestone, setMilestone] = useState(null);
  const [cheers, setCheers] = useState([]);          // torcidas recebidas (mostradas no popup de sequência perdida)

  const validateStreak = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId || !profile) return;

    try {
      // 1. Acerta a ofensiva no banco e devolve o valor atual
      const { data: correctedStreak, error: rpcError } = await supabase
        .rpc('get_corrected_streak', { p_user_id: userId });
      if (rpcError) throw rpcError;

      // 2. Avisos pendentes, recorde e congelamentos
      const { data: fresh, error: profileError } = await supabase
        .from('profiles')
        .select('streak_reset_pending, streak_freeze_pending, streak_freezes, longest_streak, last_streak_update')
        .eq('id', userId)
        .single();
      if (profileError) throw profileError;

      // 3. Sincroniza o contexto
      setProfile(prev => (prev ? {
        ...prev,
        streak: correctedStreak,
        longest_streak: fresh.longest_streak,
        streak_freezes: fresh.streak_freezes,
        last_streak_update: fresh.last_streak_update,
      } : prev));

      if (fresh.streak_freeze_pending) {
        setPopup({ kind: 'freeze', freezesLeft: fresh.streak_freezes });
        return;
      }
      if (fresh.streak_reset_pending) {
        setPopup({ kind: 'lost', freezesLeft: fresh.streak_freezes });
        fetchReceivedCheers(userId, 3).then(setCheers).catch(() => {});
        return;
      }

      // 4. Marco novo (só quando não há outro popup)
      const { data: unseen } = await supabase
        .from('streak_milestones')
        .select('milestone')
        .eq('user_id', userId)
        .eq('seen', false)
        .order('milestone', { ascending: false })
        .limit(1);
      if (unseen?.length) setMilestone(unseen[0].milestone);
    } catch (err) {
      console.warn('useStreakValidation.validateStreak:', err.message);
    }
  }, [session?.user?.id, profile?.streak, profile?.last_streak_update]);

  const dismissStreakPopup = useCallback(async () => {
    setPopup(null);
    if (!session?.user?.id) return;
    try {
      await supabase
        .from('profiles')
        .update({ streak_reset_pending: false, streak_freeze_pending: false })
        .eq('id', session.user.id);
    } catch (err) {
      console.warn('useStreakValidation.dismissStreakPopup:', err.message);
    }
  }, [session?.user?.id]);

  const dismissMilestone = useCallback(async () => {
    setMilestone(null);
    if (!session?.user?.id) return;
    try {
      await supabase
        .from('streak_milestones')
        .update({ seen: true })
        .eq('user_id', session.user.id)
        .eq('seen', false);
    } catch (err) {
      console.warn('useStreakValidation.dismissMilestone:', err.message);
    }
  }, [session?.user?.id]);

  return {
    validateStreak,
    showStreakPopup: !!popup,
    popupKind: popup?.kind ?? 'lost',
    freezesLeft: popup?.freezesLeft ?? 0,
    cheers,
    dismissStreakPopup,
    milestone,
    dismissMilestone,
  };
}
