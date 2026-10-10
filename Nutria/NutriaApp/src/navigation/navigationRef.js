// src/navigation/navigationRef.js
//
// Ref global de navegação — permite navegar a partir de fora da árvore de
// componentes (ex: handler de notificação push tocada pelo usuário).

import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

export function navigateFromNotification(name, params) {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate(name, params);
}
