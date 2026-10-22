// src/components/RecipePickerModal.js
//
// Escolher a receita com que uma refeição foi feita: sem texto, mostra as "Minhas receitas" e as
// receitas "Salvas"; digitando, busca receitas de qualquer pessoa pelo título.

import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal, View, Text, TextInput, Image, TouchableOpacity, Pressable, FlatList,
  ActivityIndicator, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { FONTS } from '../theme';

const SELECT = 'id, image_url, recipe, user_id, profiles ( username )';
const toItem = (p) => ({ id: p.id, title: p.recipe?.title ?? 'Receita', author: p.profiles?.username ?? '', image: p.image_url, ownerId: p.user_id });

async function fetchMine(userId) {
  const { data } = await supabase.from('posts').select(SELECT)
    .eq('post_type', 'recipe').eq('user_id', userId).order('created_at', { ascending: false }).limit(20);
  return (data ?? []).map(toItem);
}

async function fetchSaved(userId) {
  const { data: rows } = await supabase.from('saved_posts').select('post_id')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(100);
  const ids = (rows ?? []).map(r => r.post_id);
  if (ids.length === 0) return [];
  const { data } = await supabase.from('posts').select(SELECT).in('id', ids).eq('post_type', 'recipe').limit(20);
  return (data ?? []).map(toItem);
}

async function searchRecipes(term) {
  // tira o que quebraria o filtro do PostgREST
  const t = term.replace(/[,()%*\\]/g, ' ').trim();
  if (!t) return [];
  const { data } = await supabase.from('posts').select(SELECT)
    .eq('post_type', 'recipe').filter('recipe->>title', 'ilike', `%${t}%`)
    .order('created_at', { ascending: false }).limit(30);
  return (data ?? []).map(toItem);
}

function RecipeRow({ item, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.row} onPress={() => onPress(item)} activeOpacity={0.7} accessibilityRole="button">
      <Image source={{ uri: item.image }} style={styles.thumb} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>{item.title}</Text>
        {!!item.author && <Text style={styles.rowAuthor}>@{item.author}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />
    </TouchableOpacity>
  );
}

export default function RecipePickerModal({ visible, userId, onClose, onPick }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [query,   setQuery]   = useState('');
  const [mine,    setMine]    = useState([]);
  const [saved,   setSaved]   = useState([]);
  const [found,   setFound]   = useState([]);
  const [loading, setLoading] = useState(false);
  const term = query.trim();

  // Ao abrir: minhas receitas e as salvas
  useEffect(() => {
    if (!visible || !userId) return undefined;
    let alive = true;
    setQuery('');
    setLoading(true);
    Promise.all([fetchMine(userId), fetchSaved(userId)])
      .then(([m, s]) => { if (alive) { setMine(m); setSaved(s); } })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [visible, userId]);

  // Digitando: busca por título (com um pequeno atraso)
  useEffect(() => {
    if (!visible || !term) { setFound([]); return undefined; }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      searchRecipes(term).then((r) => { if (alive) setFound(r); }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [visible, term]);

  // Lista única com títulos de seção
  const data = useMemo(() => {
    if (term) return found.map(i => ({ ...i, key: `f${i.id}` }));
    const savedOnly = saved.filter(s => !mine.some(m => m.id === s.id));
    return [
      ...(mine.length ? [{ key: 'h-mine', header: 'Minhas receitas' }, ...mine.map(i => ({ ...i, key: `m${i.id}` }))] : []),
      ...(savedOnly.length ? [{ key: 'h-saved', header: 'Salvas' }, ...savedOnly.map(i => ({ ...i, key: `s${i.id}` }))] : []),
    ];
  }, [term, found, mine, saved]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>Escolher receita</Text>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={17} color={colors.textSubtitle} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar receita pelo título..."
              placeholderTextColor={colors.textSubtitle}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={17} color={colors.textSubtitle} />
              </TouchableOpacity>
            )}
          </View>

          {loading && data.length === 0 ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: 28 }} />
          ) : data.length === 0 ? (
            <Text style={styles.empty}>
              {term ? 'Nenhuma receita com esse título.' : 'Você ainda não tem receitas nem receitas salvas. Busque pelo título.'}
            </Text>
          ) : (
            <FlatList
              data={data}
              keyExtractor={(i) => i.key}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 380 }}
              renderItem={({ item }) => (item.header
                ? <Text style={styles.section}>{item.header}</Text>
                : <RecipeRow item={item} onPress={onPick} />)}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop:    { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:       { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  handle:      { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  title:       { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  searchBar:   { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 22, backgroundColor: colors.lightGray },
  searchInput: { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong, padding: 0 },
  section:     { fontFamily: FONTS.bold, fontSize: 13, color: colors.textSubtitle, marginTop: 12, marginBottom: 4 },
  row:         { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  thumb:       { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.lightGray },
  rowTitle:    { fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong },
  rowAuthor:   { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  empty:       { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20, color: colors.textSubtitle, textAlign: 'center', marginVertical: 28 },
});
