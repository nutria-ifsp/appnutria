// src/utils/terms.js
//
// Termos de Uso e Política de Privacidade (LGPD): documento, versão aceita e contato.
//
// TERMS_VERSION identifica o texto que a pessoa aceitou (gravado em profiles.terms_version). Quando o
// documento mudar, aumente a versão: todo mundo vê o aceite de novo na próxima abertura do app.
//
// ⚠️ O texto dos Termos e da Política deve ser revisado por quem responde juridicamente pelo projeto
// (e precisa citar os serviços de terceiros usados: Supabase, Expo e, quando houver, analytics e
// relatório de erros). O documento é o PDF em TERMS_URL.

import { supabase } from '../../supabase';

export const TERMS_URL = 'https://nutria-ifsp.github.io/website/doc/TC-PP-NUTRIA.pdf';
export const TERMS_VERSION = '2026-10-22';

// ⚠️ Troque pelo e-mail de privacidade real do projeto (ainda não existe no repositório)
export const PRIVACY_CONTACT_EMAIL = 'privacidade@nutria.app';

// Inventário dos dados que o app guarda (mostrado em Configurações > Privacidade e dados)
export const DATA_INVENTORY = [
  { icon: 'person-outline',       title: 'Conta e perfil',        text: 'E-mail, nome, nome de usuário, foto, objetivo, sexo, idade, altura, peso e meta de calorias.' },
  { icon: 'leaf-outline',         title: 'Alimentação e saúde',   text: 'Dietas e restrições do perfil alimentar. As alergias ficam numa tabela privada que só você lê.' },
  { icon: 'images-outline',       title: 'Posts',                 text: 'Fotos, legendas, tipo da refeição, grupos alimentares, receitas e conquistas que você publica.' },
  { icon: 'chatbubbles-outline',  title: 'Interações',            text: 'Comentários, curtidas, reações, posts salvos, mensagens de grupo, quem você segue e quem segue você.' },
  { icon: 'flame-outline',        title: 'Progresso',             text: 'Ofensiva (dias em que você postou), metas da semana e conquistas.' },
  { icon: 'notifications-outline', title: 'Notificações',         text: 'O token do seu aparelho para enviar avisos, e as suas preferências de notificação.' },
  { icon: 'globe-outline',        title: 'Fuso horário',          text: 'O fuso do seu celular, para contar os dias da ofensiva no seu horário.' },
];

// Serviços de terceiros que processam dados do app
export const THIRD_PARTIES = [
  { name: 'Supabase', text: 'Banco de dados, autenticação e armazenamento das fotos.' },
  { name: 'Expo', text: 'Envio de notificações para o seu aparelho.' },
];

// Grava o aceite (data do servidor e versão) no perfil de quem está logado
export async function acceptTerms() {
  const { error } = await supabase.rpc('accept_terms', { p_version: TERMS_VERSION });
  return { error };
}
