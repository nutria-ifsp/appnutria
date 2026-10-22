// src/context/SavedPostsContext.js
//
// Estado "salvo" dos posts, compartilhado por todas as telas. Em vez de cada tela
// que carrega posts (feed, detalhe, grupos...) enriquecer os dados, os ids salvos
// do usuário são carregados UMA vez (uma consulta, paginada só se passar de 1000) e
// qualquer PostCard consulta o conjunto. Assim o ícone fica igual em todo lugar e
// salvar no feed já aparece salvo no detalhe, sem recarregar nada.
//
// Salvar é privado: a tabela saved_posts só deixa cada usuário ver os próprios.

import React, {
  createContext, useContext, useState, useEffect, useCallback, useRef, useMemo,
} from 'react';
import { supabase } from '../../supabase';
import { useUser } from './UserContext';

const PAGE = 1000; // limite padrão de linhas por consulta do Supabase

const SavedPostsContext = createContext({
  isSaved: () => false,
  toggleSave: async () => true,
  version: 0,
});

async function fetchAllSavedIds(userId) {
  const ids = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('saved_posts')
      .select('post_id')
      .eq('user_id', userId)
      .range(from, from + PAGE - 1);
    if (error) { console.warn('SavedPosts.load:', error.message); break; }
    ids.push(...(data ?? []).map(r => r.post_id));
    if ((data?.length ?? 0) < PAGE) break;
  }
  return ids;
}

export function SavedPostsProvider({ children }) {
  const { session } = useUser();
  const userId = session?.user?.id;

  const [savedIds, setSavedIds] = useState(() => new Set());
  // Sobe a cada mudança: a área "Salvos" do perfil recarrega a grade quando muda
  const [version, setVersion]   = useState(0);
  const pending = useRef(new Set());
  const idsRef  = useRef(savedIds);
  idsRef.current = savedIds;

  useEffect(() => {
    setSavedIds(new Set());
    if (!userId) return;
    let alive = true;
    fetchAllSavedIds(userId).then((ids) => { if (alive) setSavedIds(new Set(ids)); });
    return () => { alive = false; };
  }, [userId]);

  const isSaved = useCallback((postId) => savedIds.has(postId), [savedIds]);

  // Otimista: o ícone muda na hora e volta atrás se o banco recusar.
  // Retorna true se deu certo (a tela pode avisar quando falha).
  const toggleSave = useCallback(async (postId) => {
    if (!userId) return false;
    if (pending.current.has(postId)) return true; // ignora toque durante a chamada anterior
    pending.current.add(postId);

    const wasSaved = idsRef.current.has(postId);
    const apply = (saved) => setSavedIds((prev) => {
      const next = new Set(prev);
      if (saved) next.add(postId); else next.delete(postId);
      return next;
    });
    apply(!wasSaved);

    // `version` só sobe DEPOIS da chamada ao banco: quem recarrega a grade "Salvos" a
    // partir dela não pode buscar antes do insert/delete terminar (o item voltaria).
    try {
      const { error } = wasSaved
        ? await supabase.from('saved_posts').delete().eq('user_id', userId).eq('post_id', postId)
        // 23505 = já estava salvo (duplicado): o resultado desejado já vale
        : await supabase.from('saved_posts').insert({ user_id: userId, post_id: postId });
      if (error && error.code !== '23505') throw error;
      return true;
    } catch (err) {
      console.warn('SavedPosts.toggle:', err.message);
      apply(wasSaved);
      return false;
    } finally {
      pending.current.delete(postId);
      setVersion(v => v + 1);
    }
  }, [userId]);

  const value = useMemo(() => ({ isSaved, toggleSave, version }), [isSaved, toggleSave, version]);
  return <SavedPostsContext.Provider value={value}>{children}</SavedPostsContext.Provider>;
}

export const useSavedPosts = () => useContext(SavedPostsContext);
