// src/context/NotificationsContext.js
//
// Estado da tela de notificações, compartilhado entre o sino do cabeçalho (badge
// de não lidas) e a NotificationsScreen (lista). As notificações são gravadas
// pela Edge Function send-push-notification na tabela `notifications`; aqui só
// lemos, marcamos como lidas e apagamos (RLS: cada usuário só vê as próprias).

import React, {
  createContext, useContext, useState, useEffect, useCallback, useRef, useMemo,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '../../supabase';
import { useUser } from './UserContext';

const PAGE_SIZE = 20;

const NOTIFICATION_SELECT = `
  id, type, post_id, comment_id, group_id, content, read, created_at,
  actor:profiles!actor_id ( id, username, avatar_url ),
  group:groups!group_id ( id, name, image_url )
`;

const NotificationsContext = createContext({
  notifications: [],
  unreadCount: 0,
  loading: false,
  loadingMore: false,
  refresh: async () => {},
  fetchMore: async () => {},
  markRead: () => {},
  markAllRead: () => {},
  remove: () => {},
  clearAll: () => {},
});

export function NotificationsProvider({ children }) {
  const { session } = useUser();
  const userId = session?.user?.id;

  const [notifications, setNotifications] = useState([]);
  const [unreadCount,   setUnreadCount]   = useState(0);
  const [loading,       setLoading]       = useState(false);
  const [loadingMore,   setLoadingMore]   = useState(false);
  const hasMoreRef = useRef(true);

  // ── Primeira página + contagem de não lidas ───────────────────────────────
  const refresh = useCallback(async () => {
    if (!userId) return;
    const [{ data, error }, { count }] = await Promise.all([
      supabase
        .from('notifications')
        .select(NOTIFICATION_SELECT)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('read', false),
    ]);
    if (error) { console.warn('Notifications.refresh:', error.message); return; }
    setNotifications(data ?? []);
    hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
    setUnreadCount(count ?? 0);
  }, [userId]);

  // Carga inicial (ou limpeza quando troca de usuário / faz logout)
  useEffect(() => {
    setNotifications([]);
    setUnreadCount(0);
    hasMoreRef.current = true;
    if (!userId) return;
    setLoading(true);
    refresh().finally(() => setLoading(false));
  }, [userId, refresh]);

  // ── Página seguinte (rolagem infinita) ────────────────────────────────────
  const fetchMore = useCallback(async () => {
    if (!userId || loadingMore || !hasMoreRef.current) return;
    const last = notifications[notifications.length - 1];
    if (!last) return;
    setLoadingMore(true);
    const { data, error } = await supabase
      .from('notifications')
      .select(NOTIFICATION_SELECT)
      .eq('user_id', userId)
      .lt('created_at', last.created_at)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (error) {
      console.warn('Notifications.fetchMore:', error.message);
    } else {
      hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
      setNotifications(prev => {
        const known = new Set(prev.map(n => n.id));
        return [...prev, ...(data ?? []).filter(n => !known.has(n.id))];
      });
    }
    setLoadingMore(false);
  }, [userId, loadingMore, notifications]);

  // ── Tempo real: notificação nova entra no topo da lista ───────────────────
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        async (payload) => {
          // O payload não traz os joins (autor/grupo) — busca a linha completa
          const { data } = await supabase
            .from('notifications')
            .select(NOTIFICATION_SELECT)
            .eq('id', payload.new.id)
            .maybeSingle();
          if (!data) return;
          setNotifications(prev => (prev.some(n => n.id === data.id) ? prev : [data, ...prev]));
          setUnreadCount(c => c + 1);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  // Ao voltar para o app (ex.: depois de tocar num push), ressincroniza
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [userId, refresh]);

  // ── Ações (otimistas; ressincroniza se o banco recusar) ───────────────────
  const markRead = useCallback((id) => {
    const target = notifications.find(n => n.id === id);
    if (!target || target.read) return;
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    setUnreadCount(c => Math.max(0, c - 1));
    supabase.from('notifications').update({ read: true }).eq('id', id).then(({ error }) => {
      if (error) { console.warn('Notifications.markRead:', error.message); refresh(); }
    });
  }, [notifications, refresh]);

  const markAllRead = useCallback(() => {
    if (!userId) return;
    setNotifications(prev => prev.map(n => (n.read ? n : { ...n, read: true })));
    setUnreadCount(0);
    supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false)
      .then(({ error }) => {
        if (error) { console.warn('Notifications.markAllRead:', error.message); refresh(); }
      });
  }, [userId, refresh]);

  const remove = useCallback((id) => {
    const target = notifications.find(n => n.id === id);
    if (!target) return;
    setNotifications(prev => prev.filter(n => n.id !== id));
    if (!target.read) setUnreadCount(c => Math.max(0, c - 1));
    supabase.from('notifications').delete().eq('id', id).then(({ error }) => {
      if (error) { console.warn('Notifications.remove:', error.message); refresh(); }
    });
  }, [notifications, refresh]);

  const clearAll = useCallback(() => {
    if (!userId) return;
    setNotifications([]);
    setUnreadCount(0);
    hasMoreRef.current = false;
    supabase.from('notifications').delete().eq('user_id', userId).then(({ error }) => {
      if (error) { console.warn('Notifications.clearAll:', error.message); refresh(); }
    });
  }, [userId, refresh]);

  const value = useMemo(() => ({
    notifications, unreadCount, loading, loadingMore,
    refresh, fetchMore, markRead, markAllRead, remove, clearAll,
  }), [notifications, unreadCount, loading, loadingMore, refresh, fetchMore, markRead, markAllRead, remove, clearAll]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
