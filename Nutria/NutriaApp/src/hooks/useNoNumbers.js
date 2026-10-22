// src/hooks/useNoNumbers.js
//
// "Modo sem números" (profiles.no_numbers_mode): quando ligado, o app esconde para a pessoa os
// números que costumam alimentar comparação e controle — calorias e metas calóricas, dias de
// sequência, contagens de curtidas/comentários/seguidores e as contagens de progresso das metas.
// É só exibição: o app continua calculando tudo e salvando os dados normalmente.

import { useUser } from '../context/UserContext';

export function useNoNumbers() {
  const { profile } = useUser();
  return !!profile?.no_numbers_mode;
}
