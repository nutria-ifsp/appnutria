// src/hooks/useMealReminders.js
//
// Mantém os lembretes de refeição (notificações locais) em dia: reagenda ao entrar na conta e toda vez
// que o app volta para o primeiro plano. Reagendar também acontece ao postar e ao mudar os ajustes
// (veja utils/mealReminders).

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { rescheduleMealReminders } from '../utils/mealReminders';

export function useMealReminders(userId) {
  useEffect(() => {
    if (!userId) return undefined;
    rescheduleMealReminders(userId);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') rescheduleMealReminders(userId);
    });
    return () => sub.remove();
  }, [userId]);
}
