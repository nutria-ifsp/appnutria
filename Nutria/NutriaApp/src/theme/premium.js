// src/theme/premium.js
//
// Paleta ROXA dos recursos Premium (análise de refeição por IA, dashboard, sugestões e
// despensa). É a mesma identidade da antiga tela de lista de espera (roxo vibrante), usada
// para diferenciar o que é Premium do que é do plano básico (laranja).
//
// Como usar dentro de um componente:
//   const P = usePremiumColors();
//   <View style={{ backgroundColor: P.soft }}> ... <Text style={{ color: P.main }}> ...
//
// Os valores mudam sozinhos entre tema claro e escuro.

import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';

const LIGHT = {
  main:   '#7C3AED', // roxo vibrante: botões, ícones, destaques
  deep:   '#1E1040', // roxo bem escuro: selos e faixas
  mid:    '#5B21B6', // roxo intermediário: títulos sobre fundo claro
  glow:   '#A78BFA', // roxo claro "brilhante": gráficos, detalhes
  accent: '#C4B5FD', // lilás: texto sobre fundo escuro
  soft:   '#F3EEFF', // fundo suave: cartões e círculos de ícone
  border: '#E4D9FF', // borda suave dos cartões
  onMain: '#FFFFFF', // texto sobre fundo roxo
};

const DARK = {
  main:   '#8B5CF6',
  deep:   '#1E1040',
  mid:    '#C4B5FD',
  glow:   '#A78BFA',
  accent: '#C4B5FD',
  soft:   '#2A1F4D',
  border: '#3B2E6B',
  onMain: '#FFFFFF',
};

export const PREMIUM = LIGHT;

export function usePremiumColors() {
  const { isDark } = useTheme();
  return useMemo(() => (isDark ? DARK : LIGHT), [isDark]);
}
