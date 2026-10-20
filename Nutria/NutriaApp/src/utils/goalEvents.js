// src/utils/goalEvents.js
//
// Aviso simples entre telas: quando a pessoa curte, reage ou comenta num post, quem acompanha a
// meta "Incentivar" (o aviso discreto no topo) recebe o sinal, sem as telas conhecerem a meta.

const listeners = new Set();

export function emitInteraction() {
  listeners.forEach((fn) => { try { fn(); } catch (e) { console.warn('goalEvents:', e.message); } });
}

// Retorna a função que cancela a assinatura
export function onInteraction(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
