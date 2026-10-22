// src/hooks/useCountVisibility.js
//
// Ponto único que decide se um número (curtidas, comentários, seguidores...) deve ser
// escondido. Duas preferências no perfil:
//   - hide_counts:    esconde os números para MIM, em todo o app;
//   - hide_my_counts: esconde para os OUTROS os números dos MEUS posts e do meu perfil.
//
// Um número fica escondido se EU escondo todos os números, ou se o DONO do conteúdo
// escondeu os dele e quem está vendo não é o próprio dono (o dono sempre vê os seus,
// a menos que ele mesmo tenha ligado "Ocultar contagens").
//
// É só exibição: o banco continua contando e as notificações não mudam.

import { useCallback } from 'react';
import { useUser } from '../context/UserContext';

// Texto no lugar do número escondido
export const HIDDEN_COUNT = '–';

export function isCountHidden({ viewerHides, ownerHides, isOwner }) {
  return !!viewerHides || (!!ownerHides && !isOwner);
}

export function useCountVisibility() {
  const { profile, session } = useUser();
  const viewerId    = session?.user?.id;
  // "Modo sem números" esconde as contagens também, sem precisar ligar "Ocultar contagens"
  const viewerHides = !!profile?.hide_counts || !!profile?.no_numbers_mode;

  // owner: { id, hide_my_counts } — o autor do post/comentário ou o dono do perfil
  const isHidden = useCallback((owner) => isCountHidden({
    viewerHides,
    ownerHides: owner?.hide_my_counts,
    isOwner:    !!owner?.id && owner.id === viewerId,
  }), [viewerHides, viewerId]);

  return { viewerHides, isHidden };
}
