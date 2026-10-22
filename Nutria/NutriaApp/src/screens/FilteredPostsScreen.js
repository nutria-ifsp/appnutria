// src/screens/FilteredPostsScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Grade paginada de posts filtrados por hashtag (params.tag) e/ou tipo de refeição
// (params.mealType). Aberta ao tocar numa #hashtag, no selo de tipo de refeição de
// um post, ou pela aba Hashtags da busca. As consultas passam pela RLS, então só
// aparecem posts que o usuário pode ver.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, Image, TouchableOpacity, FlatList, Modal, Pressable,
  StyleSheet, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import DietFilterChip from '../components/DietFilterChip';
import DietChips from '../components/DietChips';
import { getDiet, normalizeDiets } from '../utils/diets';
import { POST_TYPES } from '../utils/postTypes';
import { supabase } from '../../supabase';
import MealTypeChips from '../components/MealTypeChips';
import { getMealType } from '../utils/mealTypes';
import { FONTS, SPACING } from '../theme';

const PAGE_SIZE      = 30;
const GRID_GAP       = 2;
const GRID_ITEM_SIZE = Math.floor((Dimensions.get('window').width - GRID_GAP * 2) / 3);

const GridItem = React.memo(function GridItem({ post, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.item} onPress={() => onPress(post.id)} activeOpacity={0.85}>
      <Image source={{ uri: post.image_url }} style={styles.img} resizeMode="cover" />
      {post.post_type === 'recipe' && (
        <View style={styles.recipeBadge}>
          <Ionicons name="book" size={12} color="#FFFFFF" />
        </View>
      )}
    </TouchableOpacity>
  );
});

// Todos | Refeições | Receitas
function TypeFilterChips({ value, onChange, activeFilters, onOpenFilters }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const options = [{ key: 'all', label: 'Todos' }, ...POST_TYPES.map(t => ({ key: t.key, label: t.plural, icon: t.icon }))];
  return (
    <View>
    <View style={styles.typeRow}>
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.typeChip, active && styles.typeChipActive]}
            onPress={() => onChange(opt.key)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.typeText, active && styles.typeTextActive]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
      <TouchableOpacity style={styles.filtersBtn} onPress={onOpenFilters} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Filtros">
        <Ionicons name="options-outline" size={16} color={colors.primary} />
        <Text style={styles.filtersBtnText}>Filtros</Text>
        {activeFilters > 0 && (
          <View style={styles.filtersBadge}><Text style={styles.filtersBadgeText}>{activeFilters}</Text></View>
        )}
      </TouchableOpacity>
    </View>
  );
}

// Janela de filtros: tipo de refeição, dietas e "compatível com a minha dieta". As escolhas ficam
// num rascunho e só valem ao tocar em "Ver posts"; fechar a janela de outro jeito descarta.
function FiltersModal({ visible, onClose, showMeal, meal, diets, hasDiets, compat, onApply }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [draftMeal,   setDraftMeal]   = useState(meal);
  const [draftDiets,  setDraftDiets]  = useState(diets);
  const [draftCompat, setDraftCompat] = useState(compat);

  // Cada vez que a janela abre, o rascunho parte do que está valendo
  useEffect(() => {
    if (visible) { setDraftMeal(meal); setDraftDiets(diets); setDraftCompat(compat); }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Filtros</Text>

          {showMeal && (
            <>
              <Text style={styles.sheetSection}>Tipo de refeição</Text>
              <MealTypeChips value={draftMeal} onChange={setDraftMeal} allLabel="Todas" />
            </>
          )}
          <Text style={styles.sheetSection}>Dietas</Text>
          <DietChips value={draftDiets} onChange={setDraftDiets} />
          {hasDiets && <DietFilterChip value={draftCompat} onChange={setDraftCompat} style={{ marginTop: 10 }} />}

          <View style={styles.sheetActions}>
            <TouchableOpacity
              style={styles.sheetClear}
              onPress={() => { setDraftMeal(null); setDraftDiets([]); setDraftCompat(false); }}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetClearText}>Limpar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sheetDone}
              onPress={() => onApply({ meal: draftMeal, diets: draftDiets, compat: draftCompat })}
              activeOpacity={0.85}
            >
              <Text style={styles.sheetDoneText}>Ver posts</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function EmptyState({ loading, error, tag, diet, text, type, onRetry }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (loading) {
    return <View style={styles.empty}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }
  if (error) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Não foi possível carregar</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.8}>
          <Text style={styles.retryText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <Ionicons name="images-outline" size={52} color={colors.textSubtitle} />
      <Text style={styles.emptyTitle}>Nenhum post por aqui</Text>
      <Text style={styles.emptySubtitle}>
        {type === 'recipe' && !text && !tag && !diet ? 'Ainda não há receitas por aqui.' : text ? 'Nenhum post tem essa palavra na descrição, no título ou nos ingredientes.' : tag ? 'Ninguém usou essa hashtag ainda (neste tipo de refeição).' : (diet ? 'Ainda não há posts marcados com essa dieta.' : 'Ainda não há posts desse tipo de refeição.')}
      </Text>
    </View>
  );
}

export default function FilteredPostsScreen({ route, navigation }) {
  const { tag = null, mealType: initialMeal = null, diet = null, text = null, postType: initialType = 'all', recipeId = null, recipeTitle = null } = route.params ?? {};
  const { profile } = useUser();
  // "Compatível com a minha dieta": só posts marcados com todas as dietas do perfil
  const myDiets = useMemo(() => normalizeDiets(profile?.diets), [profile?.diets]);
  const [compat, setCompat] = useState(false);
  const myDietsKey = compat ? myDiets.join(',') : '';
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [meal,        setMeal]        = useState(initialMeal);
  const [type,        setType]        = useState(initialType);   // 'all' | 'meal' | 'recipe'
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dietsSel,    setDietsSel]    = useState(diet ? [diet] : []);   // dietas que o post precisa ter (todas)
  const dietsKey = dietsSel.join(',');

  const [posts,       setPosts]       = useState([]);
  const [total,       setTotal]       = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error,       setError]       = useState(false);
  const hasMoreRef = useRef(true);
  const requestRef = useRef(0);   // ignora respostas de filtros antigos

  const fetchPage = useCallback(async (offset) => {
    // Com hashtag, junta com post_hashtags (inner join) e filtra pela tag
    let query = supabase
      .from('posts')
      .select(
        tag
          ? 'id, image_url, image_urls, meal_type, post_type, created_at, post_hashtags!inner(tag)'
          : 'id, image_url, image_urls, meal_type, post_type, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    if (tag)  query = query.eq('post_hashtags.tag', tag);
    if (type !== 'all') query = query.eq('post_type', type);
    if (meal && type !== 'recipe') query = query.eq('meal_type', meal);   // tipo de refeição só vale para refeições
    if (recipeId) query = query.eq('recipe_post_id', recipeId);
    if (dietsKey) query = query.contains('diets', dietsKey.split(','));
    if (text) {
      // palavra na descrição (legenda), no título ou nos ingredientes de uma receita; tira o que quebraria o filtro
      const t = text.replace(/[,()%*\\]/g, ' ').trim();
      if (t) query = query.or(`caption.ilike.%${t}%,recipe->>title.ilike.%${t}%,recipe->>ingredients.ilike.%${t}%`);
    }
    if (myDietsKey) query = query.contains('diets', myDietsKey.split(','));
    return query;
  }, [tag, meal, type, dietsKey, text, recipeId, myDietsKey]);

  const loadFirst = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(false);
    const { data, count, error: err } = await fetchPage(0);
    if (request !== requestRef.current) return;
    if (err) {
      console.warn('FilteredPosts.loadFirst:', err.message);
      setPosts([]); setTotal(null); setError(true);
    } else {
      setPosts(data ?? []);
      setTotal(count ?? (data?.length ?? 0));
      hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
    }
    setLoading(false);
  }, [fetchPage]);

  // Se a tela for reaproveitada com outros parâmetros, o filtro acompanha
  useEffect(() => { setMeal(initialMeal); setType(initialType); setDietsSel(diet ? [diet] : []); }, [initialMeal, initialType, diet, tag]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMoreRef.current || posts.length === 0) return;
    const request = requestRef.current;
    setLoadingMore(true);
    const { data, error: err } = await fetchPage(posts.length);
    if (request === requestRef.current) {
      if (err) {
        console.warn('FilteredPosts.loadMore:', err.message);
      } else {
        hasMoreRef.current = (data?.length ?? 0) === PAGE_SIZE;
        setPosts(prev => {
          const known = new Set(prev.map(p => p.id));
          return [...prev, ...(data ?? []).filter(p => !known.has(p.id))];
        });
      }
    }
    setLoadingMore(false);
  }, [loading, loadingMore, posts.length, fetchPage]);

  const openPost = useCallback((postId) => {
    navigation.navigate('PostDetail', { postId });
  }, [navigation]);

  const renderItem = useCallback(({ item }) => <GridItem post={item} onPress={openPost} />, [openPost]);
  const keyExtractor = useCallback((item) => String(item.id), []);

  const dietInfo = getDiet(diet);
  const title = recipeId ? `Feitas com ${recipeTitle ?? 'a receita'}` : tag ? `#${tag}` : (text ? `"${text}"` : (dietInfo ? dietInfo.badge
    : (type === 'recipe' ? 'Receitas' : (getMealType(meal)?.label ?? (type === 'meal' ? 'Refeições' : 'Posts')))));
  const subtitle = total == null
    ? null
    : `${total} ${total === 1 ? 'post' : 'posts'}`;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
        </View>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.chipsWrap}>
        <TypeFilterChips
          value={type}
          onChange={setType}
          activeFilters={(meal && type !== 'recipe' ? 1 : 0) + dietsSel.length + (compat ? 1 : 0)}
          onOpenFilters={() => setFiltersOpen(true)}
        />
      </View>

      <FiltersModal
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        showMeal={type !== 'recipe'}
        meal={meal}
        diets={dietsSel}
        hasDiets={myDiets.length > 0}
        compat={compat}
        onApply={({ meal: m, diets: d, compat: c }) => {
          setMeal(m); setDietsSel(d); setCompat(c);
          setFiltersOpen(false);
        }}
      />

      <FlatList
        data={posts}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        numColumns={3}
        columnWrapperStyle={styles.column}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={<EmptyState loading={loading} error={error} tag={tag} diet={diet} text={text} type={type} onRetry={loadFirst} />}
        ListFooterComponent={loadingMore
          ? <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 16 }} />
          : <View style={{ height: 24 }} />}
        contentContainerStyle={posts.length === 0 ? styles.emptyList : undefined}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container:      { flex: 1, backgroundColor: colors.background },
  headerBar:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  titleWrap:      { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  headerTitle:    { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  headerSubtitle: { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 1 },
  typeRow:        { flexDirection: 'row', gap: 8 },
  filtersBtn:     { alignSelf: 'flex-start', marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: colors.primary },
  filtersBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  filtersBadge:   { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  filtersBadgeText: { fontFamily: FONTS.bold, fontSize: 11, color: '#FFFFFF' },
  sheetBackdrop:  { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:          { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  sheetHandle:    { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  sheetTitle:     { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  sheetSection:   { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong, marginTop: 16, marginBottom: 8 },
  sheetActions:   { flexDirection: 'row', gap: 12, marginTop: 24 },
  sheetClear:     { flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lightGray },
  sheetClearText: { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },
  sheetDone:      { flex: 2, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  sheetDoneText:  { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  typeChip:       { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 16, backgroundColor: colors.lightGray },
  typeChipActive: { backgroundColor: colors.primary },
  typeText:       { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  typeTextActive: { fontFamily: FONTS.bold, color: '#FFFFFF' },
  recipeBadge:    { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  chipsWrap:      { paddingHorizontal: SPACING.md, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.lightGray },

  column:         { gap: GRID_GAP },
  item:           { width: GRID_ITEM_SIZE, height: GRID_ITEM_SIZE, marginBottom: GRID_GAP },
  img:            { width: '100%', height: '100%', backgroundColor: colors.lightGray },

  emptyList:      { flexGrow: 1 },
  empty:          { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 8 },
  emptyTitle:     { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, marginTop: 8, textAlign: 'center' },
  emptySubtitle:  { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', lineHeight: 20 },
  retryBtn:       { marginTop: 8, paddingVertical: 9, paddingHorizontal: 20, borderRadius: 20, backgroundColor: colors.primary },
  retryText:      { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
});
