// src/utils/cheers.js
//
// Torcida (incentivo rápido): mensagens curtas de apoio entre pessoas. As regras (quem pode torcer,
// limite por dia, quem desligou) ficam no banco (migration 0026, trigger check_cheer); aqui só o envio,
// os textos e as leituras.

import { supabase } from '../../supabase';

// As chaves são as da tabela cheers (e da Edge Function send-push-notification)
export const CHEER_MESSAGES = [
  { key: 'bora',               text: 'Bora! 💪' },
  { key: 'voce_consegue',      text: 'Você consegue! 🌟' },
  { key: 'estou_com_voce',     text: 'Estou com você 💚' },
  { key: 'um_dia_de_cada_vez', text: 'Um dia de cada vez 🌱' },
  { key: 'orgulho',            text: 'Tenho orgulho de você 🧡' },
];

export const cheerText = (key) => CHEER_MESSAGES.find(m => m.key === key)?.text ?? 'Torcida';

// Erros do trigger check_cheer → mensagem para a pessoa
const ERRORS = {
  cheer_limit_recipient: 'Você já mandou uma torcida para essa pessoa hoje. Amanhã tem mais!',
  cheer_limit_total: 'Você chegou ao limite de torcidas de hoje. Amanhã tem mais!',
  cheer_off: 'Essa pessoa não está recebendo torcidas.',
  cheer_not_allowed: 'Você só pode torcer por quem você segue ou por quem está num grupo com você.',
  cheer_blocked: 'Não foi possível enviar a torcida.',
};

export async function sendCheer(senderId, recipientId, message) {
  const { error } = await supabase.from('cheers').insert({ sender_id: senderId, recipient_id: recipientId, message });
  if (!error) return { ok: true };
  const code = Object.keys(ERRORS).find(c => error.message?.includes(c));
  return { ok: false, code, message: code ? ERRORS[code] : 'Não foi possível enviar a torcida. Tente novamente.' };
}

// Já mandou torcida para essa pessoa hoje? (dia do aparelho; o banco confere de novo ao enviar)
export async function cheeredToday(senderId, recipientId) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const { count } = await supabase.from('cheers').select('id', { count: 'exact', head: true })
    .eq('sender_id', senderId).eq('recipient_id', recipientId).gte('created_at', midnight.toISOString());
  return (count ?? 0) > 0;
}

// Torcidas recebidas nos últimos dias, da mais recente para a mais antiga
export async function fetchReceivedCheers(userId, days = 7, limit = 20) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const { data } = await supabase
    .from('cheers')
    .select('id, message, created_at, sender:profiles!cheers_sender_id_fkey ( id, username, avatar_url )')
    .eq('recipient_id', userId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}
