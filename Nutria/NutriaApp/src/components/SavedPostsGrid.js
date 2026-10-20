// src/components/SavedPostsGrid.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Grade da área "Salvos" do perfil (só do dono): posts salvos do mais recente para o
// mais antigo, paginados por cursor (created_at do salvo). Tocar abre o post; segurar
// pergunta se quer remover dos salvos. Vive dentro do ScrollView do perfil, que avisa
// "chegou perto do fim" aumentando `loadMoreTick`.
//
// Posts excluídos nunca aparecem: a FK com ON DELETE CASCADE apaga o salvo junto.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useSavedPosts } from '../context/SavedPostsContext';
import { supabase } from '../../supabase';
import { FONTS, SPACING } from '../theme';

const PAGE_SIZE      = 30;
const GRID_GAP       = 2;
const GRID_ITEM_SIZE = Math.floor((Dimensions.get('window').width - GRID_GAP * 2) / 3);
const SELECT         = 'created_at, posts ( id, image_url, image_urls )';

const toItems = (rows) =>
  (rows ?? []).filter(r => r.posts).map(r => ({
    id: r.posts.id, image_url: r.posts.image_url, saved_at: r.created_at,
  }));

const SavedItem = React.memo(function SavedItem({ post, onOpen, onRemove }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={styles.item}
      onPress={() => onOpen(post.id)}
      onLongPress={() => onRemove(post.id)}
      delayLongPress={350}
      activeOpacity={0.85}
      accessibilityHint="Segure para remover dos salvos"
    >
      <Image source={{ uri: post.image_url }} style={styles.img} resizeMode="cover" />
      <View style={styles.badge}>
        <Ionicons name="bookmark" size={12} color="#FFF" />
      </View>
    </TouchableOpacity>
  );
});

export default function SavedPostsGrid({ navigation, userId, loadMoreTick }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { version, toggleSave } = useSavedPosts();

  const [items,       setItems]       = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error,       setError]       = useState(false);
  const hasMoreRef = useRef(true);
  const requestRef = useRef(0);        // ignora respostas de consultas antigas
  const itemsRef   = useRef([]);
  itemsRef.current = items;

  const loadFirst = useCallback(async (silent) => {
    if (!userId) return;
    const request = ++requestRef.current;
    if (!silent) setLoading(true);
    setError(false);
    const { data, error: err } = await supabase
      .from('saved_posts')
      .select(SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (request !== requestRef.current) return;
    if (err) {
      console.warn('SavedPostsGrid.loadFirst:', err.message);
      if (!silent) setItems([]);
      setError(true);
    } else {
      setItems(toItems(data));
      hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
    }
    setLoading(false);
  }, [userId]);

  // Recarrega em silêncio (sem piscar o spinner se já há itens) em dois casos:
  //  - algo foi salvo/removido em qualquer tela (`version` muda);
  //  - a tela volta ao foco, ex.: depois de excluir um post, que some dos salvos pelo
  //    banco (cascata) sem passar por toggleSave — senão ficaria um item velho na grade.
  // O useFocusEffect também cobre a primeira carga (roda ao montar).
  const versionRef = useRef(version);
  useFocusEffect(
    useCallback(() => { loadFirst(itemsRef.current.length > 0); }, [loadFirst])
  );
  useEffect(() => {
    if (versionRef.current === version) return;   // primeira renderização: já carregou pelo foco
    versionRef.current = version;
    loadFirst(true);
  }, [version, loadFirst]);

  const loadMore = useCallback(async () => {
    const last = itemsRef.current[itemsRef.current.length - 1];
    if (!last || loading || loadingMore || !hasMoreRef.current) return;
    const request = requestRef.current;
    setLoadingMore(true);
    const { data, error: err } = await supabase
      .from('saved_posts')
      .select(SELECT)
      .eq('user_id', userId)
      .lt('created_at', last.saved_at)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (request === requestRef.current) {
      if (err) {
        console.warn('SavedPostsGrid.loadMore:', err.message);
      } else {
        hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
        setItems(prev => {
          const known = new Set(prev.map(p => p.id));
          return [...prev, ...toItems(data).filter(p => !known.has(p.id))];
        });
      }
    }
    setLoadingMore(false);
  }, [userId, loading, loadingMore]);

  useEffect(() => { if (loadMoreTick) loadMore(); }, [loadMoreTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpen = useCallback((postId) => navigation.navigate('PostDetail', { postId }), [navigation]);

  const handleRemove = useCallback((postId) => {
    Alert.alert('Remover dos salvos', 'Este post deixará de aparecer em "Salvos".', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          setItems(prev => prev.filter(p => p.id !== postId));   // some da grade na hora
          const ok = await toggleSave(postId);
          if (!ok) Alert.alert('Não foi possível remover', 'Tente novamente em instantes.');
        },
      },
    ]);
  }, [toggleSave]);

  if (loading) {
    return <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />;
  }
  if (error && items.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Não foi possível carregar</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => loadFirst(false)} activeOpacity={0.8}>
          <Text style={styles.retryText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="bookmark-outline" size={44} color={colors.textSubtitle} />
        <Text style={styles.emptyTitle}>Nenhum post salvo ainda</Text>
        <Text style={styles.emptySubtitle}>
          Toque no marcador de um post para guardá-lo aqui. Só você vê o que salva.
        </Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {items.map(post => (
          <SavedItem key={post.id} post={post} onOpen={handleOpen} onRemove={handleRemove} />
        ))}
      </View>
      {loadingMore && <ActivityIndicator color={colors.primary} style={{ marginVertical: 16 }} />}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  grid:          { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  item:          { width: GRID_ITEM_SIZE, height: GRID_ITEM_SIZE },
  img:           { width: '100%', height: '100%', backgroundColor: colors.lightGray },
  badge:         { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  empty:         { alignItems: 'center', paddingVertical: SPACING.xl, paddingHorizontal: SPACING.xl, gap: 8 },
  emptyTitle:    { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, marginTop: 6, textAlign: 'center' },
  emptySubtitle: { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, textAlign: 'center', lineHeight: 19 },
  retryBtn:      { marginTop: 8, paddingVertical: 9, paddingHorizontal: 20, borderRadius: 20, backgroundColor: colors.primary },
  retryText:     { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
});
