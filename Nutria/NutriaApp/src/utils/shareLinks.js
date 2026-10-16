// src/utils/shareLinks.js
//
// Gera o link público (provisório, via GitHub Pages) de um post.
// A página de fallback tenta abrir o app via deep link (nutria://post/:id)
// e, se não conseguir, mostra uma tela "Baixe o Nutria".
//
// Domínio provisório — trocar aqui quando o Nutria tiver domínio próprio.
const SHARE_BASE_URL = 'https://nutria-ifsp.github.io/website/post';

export function getPostShareUrl(postId) {
  return `${SHARE_BASE_URL}/${postId}`;
}
