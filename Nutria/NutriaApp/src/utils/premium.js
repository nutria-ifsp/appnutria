// src/utils/premium.js
//
// Ponto ÚNICO que decide se a pessoa pode usar os recursos de IA (análise de
// refeição, sugestões, dashboard e despensa).
//
// Hoje o pagamento (Must #3) ainda não existe, então não há campo de assinatura
// no perfil. Por isso, enquanto isso não é construído:
//   - em DESENVOLVIMENTO / Expo Go (__DEV__ = true) os recursos ficam liberados,
//     para você poder testar;
//   - em um build de produção (__DEV__ = false) ficam bloqueados, e a tela de
//     Sugestões continua mostrando a lista de espera.
//
// Quando o pagamento existir, é só trocar o corpo de hasPremiumAccess() para
// ler a assinatura real (ex.: `return profile?.subscription_active === true;`).
// Nenhuma outra tela precisa mudar, porque todas chamam esta função.

// Mude para `true` se quiser liberar os recursos também em builds de produção
// (por exemplo, para uma versão de teste fechada).
export const FORCE_PREMIUM_PREVIEW = false;

export function hasPremiumAccess(/* profile */) {
  return FORCE_PREMIUM_PREVIEW || __DEV__;
}
