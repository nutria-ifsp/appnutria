// src/hooks/useTimezoneSync.js
//
// Guarda o fuso do celular no perfil (profiles.timezone), para o banco calcular o dia da ofensiva
// no fuso da pessoa. Só grava quando o fuso muda.

import { useEffect } from 'react';
import { supabase } from '../../supabase';
import { deviceTimeZone } from '../utils/streaks';

export function useTimezoneSync(userId, savedTimeZone) {
  useEffect(() => {
    if (!userId || savedTimeZone === undefined) return;   // perfil ainda não carregou
    const tz = deviceTimeZone();
    if (!tz || tz === savedTimeZone) return;
    supabase.from('profiles').update({ timezone: tz }).eq('id', userId)
      .then(({ error }) => { if (error) console.warn('useTimezoneSync:', error.message); });
  }, [userId, savedTimeZone]);
}
