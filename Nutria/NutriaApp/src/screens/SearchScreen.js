// src/screens/SearchScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, Image, TextInput, TouchableOpacity,
  StyleSheet, FlatList, ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { useFollows } from '../hooks/useFollows';
import { MEAL_TYPES } from '../utils/mealTypes';
import { DIETS } from '../utils/diets';
import { POST_TYPES } from '../utils/postTypes';
import CollapsibleSection from '../components/CollapsibleSection';
import { FONTS, SPACING, RADIUS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const recentSearchesKey = (uid) => `@nutria/search-cache:${uid}`;
const RECENT_SEARCHES_LIMIT = 6;

// Chave única por item do histórico
const itemKey = (item) => item.type === 'query' ? `q:${item.text}` : item.id;

// ── Resultado de busca normal (tamanho padrão) ────────────────────────────────
function UserSearchRow({ user, isFollowing, isOwnUser, onToggleFollow, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.8}>
      <Image source={user.avatar_url ? { uri: user.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
      <View style={styles.userInfo}>
        <Text style={styles.username}>@{user.username}</Text>
        {user.streak > 0 && (
          <Text style={styles.streak}>🔥 {user.streak} dias</Text>
        )}
      </View>
      {!isOwnUser && (
        <TouchableOpacity
          style={[styles.followBtn, isFollowing && styles.followBtnActive]}
          onPress={onToggleFollow}
          activeOpacity={0.8}
        >
          <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
            {isFollowing ? 'Seguindo' : 'Seguir'}
          </Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

// ── Perfil no histórico (compacto, sem botão seguir) ──────────────────────────
function RecentUserRow({ user, onPress, onDelete }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.recentRow} onPress={onPress} activeOpacity={0.8}>
      <Image
        source={user.avatar_url ? { uri: user.avatar_url } : DEFAULT_AVATAR}
        style={styles.recentAvatar}
      />
      <View style={styles.recentInfo}>
        <Text style={styles.recentUsername}>@{user.username}</Text>
        {user.streak > 0 && (
          <Text style={styles.recentStreak}>🔥 {user.streak} dias</Text>
        )}
      </View>
      <TouchableOpacity onPress={onDelete} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="close" size={15} color={colors.textSubtitle} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

// ── Texto de pesquisa no histórico (compacto) ─────────────────────────────────
function RecentQueryRow({ text, onPress, onDelete }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.recentRow} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.recentQueryIcon}>
        <Ionicons name="time-outline" size={14} color={colors.textSubtitle} />
      </View>
      <Text style={[styles.recentUsername, { flex: 1 }]}>{text}</Text>
      <TouchableOpacity onPress={onDelete} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="close" size={15} color={colors.textSubtitle} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

// ── Abas Pessoas | Posts ───────────────────────────────────────────────────
function SearchTabs({ value, onChange }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.tabs}>
      {[{ key: 'people', label: 'Pessoas' }, { key: 'posts', label: 'Posts' }].map(t => (
        <TouchableOpacity
          key={t.key}
          style={[styles.tab, value === t.key && styles.tabActive]}
          onPress={() => onChange(t.key)}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, value === t.key && styles.tabTextActive]}>{t.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// Sem acento e em minúsculas: "refeicao" acha "Refeição", "gluten" acha "Sem glúten"
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Linha de atalho (filtro sugerido, "buscar nas descrições", explorar...)
function SearchRow({ icon, iconColor, label, onPress, right }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.recentRow} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.recentQueryIcon}>
        <Ionicons name={icon} size={17} color={iconColor ?? colors.primary} />
      </View>
      <Text style={[styles.recentUsername, { flex: 1 }]} numberOfLines={1}>{label}</Text>
      {right ?? <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />}
    </TouchableOpacity>
  );
}

// ── Aba Posts: sem texto, explora por refeição e dieta (seções que abrem e fecham) e mostra as
// hashtags em alta. Com texto: sugere os filtros que combinam (refeição, dieta), busca nas
// descrições dos posts e lista as hashtags que começam com o texto.
function PostSearch({ query, onOpenTag, onOpenMeal, onOpenDiet, onOpenText, onOpenType }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const raw = query.trim();
  const isTag = raw.startsWith('#');
  const term = raw.replace(/^#+/, '').trim().toLowerCase();
  const [tags,    setTags]    = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_hashtags', { prefix: term, max_results: term ? 30 : 10 });
      if (!alive) return;
      setTags((data ?? []).map(h => ({ tag: h.tag, count: Number(h.post_count) })));
      setLoading(false);
    }, term ? 300 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [term]);

  // Filtros existentes que combinam com o que foi digitado (não vale para #hashtag)
  const matchTerm = norm(term);
  const suggestedMeals = useMemo(
    () => (!isTag && matchTerm.length >= 2 ? MEAL_TYPES.filter(m => norm(m.label).includes(matchTerm)) : []),
    [isTag, matchTerm],
  );
  const suggestedDiets = useMemo(
    () => (!isTag && matchTerm.length >= 2 ? DIETS.filter(d => norm(d.badge).includes(matchTerm) || norm(d.label).includes(matchTerm)) : []),
    [isTag, matchTerm],
  );

  const suggestedTypes = useMemo(
    () => (!isTag && matchTerm.length >= 3 ? POST_TYPES.filter(t => norm(t.plural).includes(matchTerm) || norm(t.label).includes(matchTerm)) : []),
    [isTag, matchTerm],
  );

  const header = term ? (
    <View>
      {!isTag && (
        <SearchRow
          icon="search"
          label={`Buscar "${raw}" nas descrições`}
          onPress={() => onOpenText(raw)}
        />
      )}
      {(suggestedMeals.length > 0 || suggestedDiets.length > 0 || suggestedTypes.length > 0) && (
        <Text style={[styles.recentTitle, { paddingTop: SPACING.md }]}>Filtros sugeridos</Text>
      )}
      {suggestedTypes.map(t => (
        <SearchRow key={t.key} icon={t.icon} label={`Tipo: ${t.plural}`} onPress={() => onOpenType(t.key)} />
      ))}
      {suggestedMeals.map(m => (
        <SearchRow key={m.key} icon={m.icon} label={`Refeição: ${m.label}`} onPress={() => onOpenMeal(m.key)} />
      ))}
      {suggestedDiets.map(d => (
        <SearchRow key={d.key} icon={d.icon} iconColor={d.color} label={`Dieta: ${d.badge}`} onPress={() => onOpenDiet(d.key)} />
      ))}
      {tags.length > 0 && <Text style={[styles.recentTitle, { paddingTop: SPACING.md }]}>Hashtags</Text>}
    </View>
  ) : (
    <View>
      <CollapsibleSection title="Explorar por tipo" defaultOpen={false} headerStyle={{ paddingHorizontal: SPACING.md }}>
        {POST_TYPES.map(t => (
          <SearchRow key={t.key} icon={t.icon} label={t.plural} onPress={() => onOpenType(t.key)} />
        ))}
      </CollapsibleSection>
      <CollapsibleSection title="Explorar por refeição" defaultOpen={false} headerStyle={{ paddingHorizontal: SPACING.md }}>
        {MEAL_TYPES.map(m => (
          <SearchRow key={m.key} icon={m.icon} label={m.label} onPress={() => onOpenMeal(m.key)} />
        ))}
      </CollapsibleSection>
      <CollapsibleSection title="Explorar por dieta" defaultOpen={false} headerStyle={{ paddingHorizontal: SPACING.md }}>
        {DIETS.map(d => (
          <SearchRow key={d.key} icon={d.icon} iconColor={d.color} label={d.badge} onPress={() => onOpenDiet(d.key)} />
        ))}
      </CollapsibleSection>
      <Text style={[styles.recentTitle, { paddingTop: SPACING.md }]}>Hashtags em alta</Text>
    </View>
  );

  return (
    <FlatList
      data={tags}
      keyExtractor={(item) => item.tag}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <SearchRow
          icon="pricetag-outline"
          label={`#${item.tag}`}
          onPress={() => onOpenTag(item.tag)}
          right={<Text style={styles.tagCount}>{item.count} {item.count === 1 ? 'post' : 'posts'}</Text>}
        />
      )}
      ListEmptyComponent={loading
        ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        : (term && !isTag) ? null : (
          <View style={styles.centerContent}>
            <Text style={[styles.emptyText, { marginTop: 24 }]}>
              {term
                ? <>Nenhuma hashtag começa com &quot;#{term}&quot;</>
                : 'Ainda não há hashtags. Use # na legenda dos seus posts!'}
            </Text>
          </View>
        )}
    />
  );
}

export default function SearchScreen({ navigation }) {
  const { session } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const currentUserId = session?.user?.id;
  const { searchUsers, fetchIsFollowing, toggleFollow, loading } = useFollows(currentUserId);

  const [query,        setQuery]        = useState('');
  const [results,      setResults]      = useState([]);
  const [followingSet, setFollowingSet] = useState(new Set());
  const [recentItems,  setRecentItems]  = useState([]);
  const [searching,    setSearching]    = useState(false);
  const [tab,          setTab]          = useState('people');   // 'people' | 'posts'

  const debounceTimer      = useRef(null);
  // Refs para evitar stale closures dentro do debounce e do handler de limpeza
  const recentItemsRef     = useRef([]);
  const hasResultsRef      = useRef(false);
  const clickedInSearchRef = useRef(false);
  const lastSearchQueryRef = useRef('');
  const currentUserIdRef   = useRef(currentUserId);

  useEffect(() => { recentItemsRef.current = recentItems; }, [recentItems]);
  useEffect(() => { currentUserIdRef.current = currentUserId; }, [currentUserId]);

  // ── Carrega histórico ao montar / trocar conta ────────────────────────────
  useEffect(() => {
    let mounted = true;
    setRecentItems([]);
    hasResultsRef.current      = false;
    clickedInSearchRef.current = false;
    lastSearchQueryRef.current = '';

    (async () => {
      if (!currentUserId) return;
      try {
        const raw = await AsyncStorage.getItem(recentSearchesKey(currentUserId));
        if (!mounted || !raw) return;
        const cached = JSON.parse(raw);
        if (!Array.isArray(cached)) return;
        // Migra formato antigo (objetos sem type) para type: 'user'
        const migrated = cached.map(item => item.type ? item : { type: 'user', ...item });
        setRecentItems(migrated);
        const userItems = migrated.filter(i => i.type === 'user');
        if (userItems.length > 0) {
          const checks = await Promise.all(
            userItems.map(u => fetchIsFollowing(u.id).then(f => ({ id: u.id, f })))
          );
          if (mounted) setFollowingSet(new Set(checks.filter(c => c.f).map(c => c.id)));
        }
      } catch {
        // cache opcional
      }
    })();

    return () => {
      mounted = false;
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [currentUserId]);

  // ── Persiste um item novo no topo (deduplicado) ───────────────────────────
  const persistItem = useCallback(async (item) => {
    const key  = itemKey(item);
    const prev = recentItemsRef.current;
    const next = [item, ...prev.filter(r => itemKey(r) !== key)].slice(0, RECENT_SEARCHES_LIMIT);
    setRecentItems(next);
    try {
      await AsyncStorage.setItem(recentSearchesKey(currentUserIdRef.current), JSON.stringify(next));
    } catch {}
  }, []);

  // ── Remove um item do histórico ───────────────────────────────────────────
  const removeItem = useCallback(async (key) => {
    const next = recentItemsRef.current.filter(r => itemKey(r) !== key);
    setRecentItems(next);
    try {
      await AsyncStorage.setItem(recentSearchesKey(currentUserIdRef.current), JSON.stringify(next));
    } catch {}
  }, []);

  // ── Abre perfil: salva no histórico apenas ao clicar ─────────────────────
  const openProfile = useCallback((userId, fromSearch = false) => {
    if (!userId) return;
    if (fromSearch) {
      const user = results.find(u => u.id === userId);
      if (user) {
        clickedInSearchRef.current = true;
        persistItem({ type: 'user', id: user.id, username: user.username, avatar_url: user.avatar_url ?? null, streak: user.streak ?? 0 });
      }
    }
    if (userId === currentUserId) {
      navigation.navigate('TabsRoot', { switchTab: 'profile' });
      return;
    }
    navigation.navigate('PublicProfile', { userId });
  }, [currentUserId, navigation, results, persistItem]);

  // ── Busca com debounce; histórico só é salvo via openProfile ─────────────
  const handleQueryChange = useCallback((text) => {
    setQuery(text);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (text.trim().length < 2) {
      // Se o usuário limpou sem clicar em nenhum perfil e havia resultados,
      // salva o texto da pesquisa no histórico
      if (!clickedInSearchRef.current && hasResultsRef.current && lastSearchQueryRef.current) {
        persistItem({ type: 'query', text: lastSearchQueryRef.current });
      }
      hasResultsRef.current      = false;
      clickedInSearchRef.current = false;
      lastSearchQueryRef.current = '';
      setResults([]);
      setSearching(false);
      return;
    }

    clickedInSearchRef.current = false;
    setSearching(true);
    debounceTimer.current = setTimeout(async () => {
      try {
        const users = await searchUsers(text);
        const corrected = await Promise.all(
          users.map(async (u) => {
            const { data: streak } = await supabase.rpc('get_corrected_streak', { p_user_id: u.id });
            return { ...u, streak: streak ?? u.streak };
          })
        );
        setResults(corrected);
        hasResultsRef.current = corrected.length > 0;
        if (corrected.length > 0) lastSearchQueryRef.current = text.trim();
        const checks = await Promise.all(
          corrected.map(u => fetchIsFollowing(u.id).then(f => ({ id: u.id, f })))
        );
        setFollowingSet(new Set(checks.filter(c => c.f).map(c => c.id)));
      } finally {
        setSearching(false);
      }
    }, 400);
  }, [searchUsers, fetchIsFollowing, persistItem]);

  const handleToggleFollow = useCallback(async (targetId) => {
    const wasFollowing = followingSet.has(targetId);
    setFollowingSet(prev => {
      const next = new Set(prev);
      wasFollowing ? next.delete(targetId) : next.add(targetId);
      return next;
    });
    await toggleFollow(targetId, wasFollowing);
  }, [followingSet, toggleFollow]);

  // Enter na aba Posts: #hashtag abre a hashtag; qualquer outro texto busca nas descrições
  const handleSubmitPosts = useCallback(() => {
    const raw = query.trim();
    if (!raw) return;
    if (raw.startsWith('#')) {
      const tag = raw.replace(/^#+/, '').trim().toLowerCase();
      if (tag) navigation.push('FilteredPosts', { tag });
      return;
    }
    navigation.push('FilteredPosts', { text: raw });
  }, [query, navigation]);

  // Trocar de aba limpa o texto (a busca de pessoas e a de hashtags são independentes)
  const handleTabChange = useCallback((next) => {
    if (next === tab) return;
    handleQueryChange('');
    setTab(next);
  }, [tab, handleQueryChange]);

  const isInSearch = query.trim().length >= 2;

  const renderSearchResult = useCallback(({ item }) => (
    <UserSearchRow
      user={item}
      isFollowing={followingSet.has(item.id)}
      isOwnUser={item.id === currentUserId}
      onToggleFollow={() => handleToggleFollow(item.id)}
      onPress={() => openProfile(item.id, true)}
    />
  ), [followingSet, handleToggleFollow, openProfile, currentUserId]);

  const renderRecentItem = useCallback(({ item }) => {
    if (item.type === 'user') {
      return (
        <RecentUserRow
          user={item}
          onPress={() => openProfile(item.id)}
          onDelete={() => removeItem(item.id)}
        />
      );
    }
    return (
      <RecentQueryRow
        text={item.text}
        onPress={() => handleQueryChange(item.text)}
        onDelete={() => removeItem(`q:${item.text}`)}
      />
    );
  }, [openProfile, removeItem, handleQueryChange]);

  const visibleItems = isInSearch ? results : recentItems;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Buscar</Text>
        <View style={{ width: 24 }} />
      </View>

      <SearchTabs value={tab} onChange={handleTabChange} />

      {/* Campo de busca */}
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={colors.textSubtitle} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder={tab === 'people' ? 'Buscar por @usuário...' : 'Buscar posts, hashtags...'}
          placeholderTextColor={colors.textSubtitle}
          value={query}
          onChangeText={tab === 'people' ? handleQueryChange : setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="search"
          onSubmitEditing={tab === 'posts' ? handleSubmitPosts : undefined}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => (tab === 'people' ? handleQueryChange('') : setQuery(''))}>
            <Ionicons name="close-circle" size={18} color={colors.textSubtitle} />
          </TouchableOpacity>
        )}
      </View>

      {/* Conteúdo */}
      {tab === 'posts' ? (
        <PostSearch
          query={query}
          onOpenTag={(tag) => navigation.push('FilteredPosts', { tag })}
          onOpenMeal={(mealType) => navigation.push('FilteredPosts', { mealType })}
          onOpenDiet={(diet) => navigation.push('FilteredPosts', { diet })}
          onOpenText={(text) => navigation.push('FilteredPosts', { text })}
          onOpenType={(postType) => navigation.push('FilteredPosts', { postType })}
        />
      ) : loading || searching ? (
        <View style={styles.centerContent}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : visibleItems.length > 0 ? (
        <FlatList
          data={visibleItems}
          keyExtractor={item => itemKey(item)}
          renderItem={isInSearch ? renderSearchResult : renderRecentItem}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={!isInSearch ? <Text style={styles.recentTitle}>Pesquisas recentes</Text> : null}
        />
      ) : isInSearch ? (
        <View style={styles.centerContent}>
          <Text style={styles.emptyText}>Nenhum resultado para &quot;{query}&quot;</Text>
        </View>
      ) : (
        <View style={styles.centerContent}>
          <Text style={styles.emptyText}>Pesquise um usuário para ver resultados recentes aqui.</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.background },
  headerBar:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle:  { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },

  tabs:         { flexDirection: 'row', paddingHorizontal: SPACING.md, paddingTop: SPACING.sm, gap: 8 },
  tab:          { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: colors.lightGray },
  tabActive:    { backgroundColor: colors.primary },
  tabText:      { fontFamily: FONTS.medium, fontSize: 14, color: colors.textSubtitle },
  tabTextActive:{ color: '#FFF', fontFamily: FONTS.bold },
  tagCount:     { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },

  searchBar:    { flexDirection: 'row', alignItems: 'center', margin: SPACING.md, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.lightGray, borderRadius: RADIUS.full },
  searchInput:  { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong, padding: 0 },

  // ── Resultado normal ──────────────────────────────────────────────────────
  row:                { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.lightGray, gap: 12 },
  avatar:             { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.lightGray },
  userInfo:           { flex: 1 },
  username:           { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  streak:             { fontFamily: FONTS.regular, fontSize: 12, color: colors.primary, marginTop: 2 },
  followBtn:          { paddingVertical: 6, paddingHorizontal: 16, borderRadius: RADIUS.sm, backgroundColor: colors.primary },
  followBtnActive:    { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.lightGray },
  followBtnText:      { fontFamily: FONTS.bold, fontSize: 13, color: '#FFF' },
  followBtnTextActive:{ color: colors.textStrong },

  // ── Histórico compacto ────────────────────────────────────────────────────
  recentRow:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.lightGray, gap: 10 },
  recentAvatar:   { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.lightGray },
  recentQueryIcon:{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.lightGray, alignItems: 'center', justifyContent: 'center' },
  recentInfo:     { flex: 1 },
  recentUsername: { fontFamily: FONTS.bold, fontSize: 13, color: colors.textStrong },
  recentStreak:   { fontFamily: FONTS.regular, fontSize: 11, color: colors.primary, marginTop: 1 },

  centerContent:  { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACING.xl },
  emptyText:      { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center' },
  recentTitle:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong, paddingHorizontal: SPACING.md, paddingTop: 4, paddingBottom: 6 },
});
