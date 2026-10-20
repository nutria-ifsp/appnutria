// src/utils/postEvents.js
//
// Aviso simples entre telas: quando um post é editado em qualquer lugar (feed, detalhe,
// grupos), quem mostra dados derivados dele — hoje o perfil, com a meta da semana — recebe
// o post novo na hora, sem depender de recarregar a tela nem do realtime do banco.

const listeners = new Set();

// Chamado por quem editou o post: `post` traz ao menos { id } e os campos novos.
export function emitPostUpdated(post) {
  listeners.forEach((fn) => { try { fn(post); } catch (e) { console.warn('postEvents:', e.message); } });
}

// Retorna a função que cancela a assinatura
export function onPostUpdated(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
