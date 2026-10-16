// src/utils/mentions.js
//
// Menções são só texto: "@username" dentro da legenda/comentário. Nada é
// guardado à parte — o render (MentionText) e as notificações (Edge Function)
// extraem os usernames do próprio texto.
//
// Regra de username (RegisterScreen): /^[a-z0-9._]{3,20}$/ — por isso a menção
// usa o mesmo conjunto de caracteres e só vale se vier no início do texto ou
// depois de um caractere que não faça parte de um username (espaço, pontuação),
// o que evita tratar e-mails ("a@b.com") como menção.

const MENTION_REGEX = /(^|[^a-z0-9._])@([a-z0-9._]{3,20})/gi;

// Ponto no fim de uma menção costuma ser pontuação da frase ("oi @maria.").
const cleanUsername = (raw) => raw.replace(/\.+$/, '').toLowerCase();

// Quebra o texto em trechos [{ text }, { text: '@maria', username: 'maria' }, ...]
export function splitMentions(text) {
  if (!text) return [];
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(MENTION_REGEX)) {
    const prefix = match[1];
    const raw = match[2];
    const username = cleanUsername(raw);
    if (username.length < 3) continue;
    const start = match.index + prefix.length;
    const end = start + 1 + username.length; // "@" + username (sem o ponto final)
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: text.slice(start, end), username });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Usernames únicos mencionados no texto
export function extractMentions(text) {
  return [...new Set(splitMentions(text).filter(p => p.username).map(p => p.username))];
}

// Trecho "@parcial" que o usuário está digitando agora (no fim do texto).
// Retorna a parte depois do "@" (pode ser '') ou null se não há menção em andamento.
export function getActiveMention(text) {
  const match = /(?:^|[^a-z0-9._])@([a-z0-9._]{0,20})$/i.exec(text ?? '');
  return match ? match[1].toLowerCase() : null;
}

// Troca o "@parcial" final pelo "@username " escolhido
export function applyMention(text, username) {
  return text.replace(/@([a-z0-9._]{0,20})$/i, `@${username} `);
}
