// src/utils/mentions.js
//
// Menções (@username) e hashtags (#tag) são só texto — nada é guardado à parte
// pelo app: o render (MentionText) e as notificações (Edge Function) extraem tudo
// do próprio texto. As hashtags da LEGENDA também vão para a tabela post_hashtags,
// mas por uma trigger do banco (migration 0007), com a mesma regra daqui.
//
// Menção — regra de username (RegisterScreen): /^[a-z0-9._]{3,20}$/. Só vale no
// início do texto ou depois de um caractere que não faça parte de um username
// (espaço, pontuação), o que evita tratar e-mails ("a@b.com") como menção.
//
// Hashtag — "#" + 1 a 30 caracteres entre letras (com acentos latinos), dígitos e
// "_". Só vale no início ou depois de um caractere que não seja de palavra (então
// "abc#tag" não é hashtag) e não pode ser só números/underscore ("#1" não conta).

const WORD = 'A-Za-z0-9_À-ÖØ-öø-ÿ';
const HASHTAG_MAX = 30;

const MENTION_REGEX = /(^|[^a-z0-9._])@([a-z0-9._]{3,20})/gi;
const HASHTAG_REGEX = new RegExp(`(^|[^${WORD}#])#([${WORD}]{1,${HASHTAG_MAX}})`, 'g');

// Ponto no fim de uma menção costuma ser pontuação da frase ("oi @maria.").
const cleanUsername = (raw) => raw.replace(/\.+$/, '').toLowerCase();
const isValidTag = (tag) => !/^[0-9_]+$/.test(tag);

// Quebra o texto em trechos:
//   { text }                              texto comum
//   { text: '@maria', username: 'maria' } menção
//   { text: '#Salada', tag: 'salada' }    hashtag (tag em minúsculas)
export function splitRichText(text) {
  if (!text) return [];

  const found = [];
  for (const m of text.matchAll(MENTION_REGEX)) {
    const username = cleanUsername(m[2]);
    if (username.length < 3) continue;
    const start = m.index + m[1].length;
    found.push({ start, end: start + 1 + username.length, username });
  }
  for (const m of text.matchAll(HASHTAG_REGEX)) {
    const tag = m[2].toLowerCase();
    if (!isValidTag(tag)) continue;
    const start = m.index + m[1].length;
    found.push({ start, end: start + 1 + m[2].length, tag });
  }
  found.sort((a, b) => a.start - b.start);

  const parts = [];
  let last = 0;
  for (const f of found) {
    if (f.start < last) continue; // sobreposição (não deve acontecer): ignora
    if (f.start > last) parts.push({ text: text.slice(last, f.start) });
    parts.push({ text: text.slice(f.start, f.end), username: f.username, tag: f.tag });
    last = f.end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Usernames únicos mencionados no texto
export function extractMentions(text) {
  return [...new Set(splitRichText(text).filter(p => p.username).map(p => p.username))];
}

// Hashtags únicas do texto (minúsculas, sem o "#")
export function extractHashtags(text) {
  return [...new Set(splitRichText(text).filter(p => p.tag).map(p => p.tag))];
}

// O que o usuário está digitando agora, no fim do texto: "@parcial" ou "#parcial".
// Retorna { type: 'mention' | 'hashtag', query } (query pode ser '') ou null.
export function getActiveToken(text) {
  const t = text ?? '';
  const mention = /(?:^|[^a-z0-9._])@([a-z0-9._]{0,20})$/i.exec(t);
  if (mention) return { type: 'mention', query: mention[1].toLowerCase() };
  const hashtag = new RegExp(`(?:^|[^${WORD}#])#([${WORD}]{0,${HASHTAG_MAX}})$`).exec(t);
  if (hashtag) return { type: 'hashtag', query: hashtag[1].toLowerCase() };
  return null;
}

// Troca o "@parcial"/"#parcial" final pelo item escolhido na lista de sugestões
//   item: { type: 'user', username } ou { type: 'tag', tag }
export function applySuggestion(text, item) {
  if (item.type === 'tag') {
    return text.replace(new RegExp(`#([${WORD}]{0,${HASHTAG_MAX}})$`), `#${item.tag} `);
  }
  return text.replace(/@([a-z0-9._]{0,20})$/i, `@${item.username} `);
}
