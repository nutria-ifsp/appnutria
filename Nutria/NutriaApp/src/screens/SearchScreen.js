// src/screens/SearchScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Ponto 2: remove hint de "2 caracteres" — exibe resultados silenciosamente.
// Ponto 3: SafeAreaView com edges para margem correta topo e baixo.

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, Image, TextInput, TouchableOpacity,
  StyleSheet, FlatList, ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { supabase } from '../../supabase';
import { useFollows } from '../hooks/useFollows';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const recentSearchesKey = (uid) => `@nutria/search-cache:${uid}`;
const RECENT_SEARCHES_LIMIT = 6;

function UserSearchRow({ user, isFollowing, isOwnUser, onToggleFollow, onPress }) {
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

export default function SearchScreen({ navigation }) {
  const { session } = useUser();
  const currentUserId = session?.user?.id;
  const { searchUsers, fetchIsFollowing, toggleFollow, loading } = useFollows(currentUserId);

  const [query,        setQuery]        = useState('');
  const [results,      setResults]      = useState([]);
  const [followingSet, setFollowingSet] = useState(new Set());
  const [recentUsers,  setRecentUsers]  = useState([]);
  const [searching,    setSearching]    = useState(false);
  const debounceTimer = useRef(null);

  useEffect(() => {
    let mounted = true;
    setRecentUsers([]);

    (async () => {
      if (!currentUserId) return;
      try {
        const raw = await AsyncStorage.getItem(recentSearchesKey(currentUserId));
        if (!mounted || !raw) return;
        const cached = JSON.parse(raw);
        if (Array.isArray(cached)) setRecentUsers(cached);
        if (Array.isArray(cached) && cached.length > 0) {
          const checks = await Promise.all(
            cached.map(u => fetchIsFollowing(u.id).then(f => ({ id: u.id, f })))
          );
          setFollowingSet(new Set(checks.filter(c => c.f).map(c => c.id)));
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

  const persistRecentUsers = useCallback(async (users) => {
    const merged = [...users, ...recentUsers]
      .filter((item, index, array) => array.findIndex(other => other.id === item.id) === index);
    const next = merged.slice(0, RECENT_SEARCHES_LIMIT);
    setRecentUsers(next);
    try {
      await AsyncStorage.setItem(recentSearchesKey(currentUserId), JSON.stringify(next));
    } catch {
      // cache opcional
    }
  }, [recentUsers]);

  const openProfile = useCallback((userId) => {
    if (!userId) return;
    if (userId === currentUserId) {
      navigation.navigate('TabsRoot', { switchTab: 'profile' });
      return;
    }
    navigation.navigate('PublicProfile', { userId });
  }, [currentUserId, navigation]);

  const handleQueryChange = useCallback((text) => {
    setQuery(text);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (text.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceTimer.current = setTimeout(async () => {
      try {
        const users = await searchUsers(text);

        // Corrige streak de cada resultado via RPC antes de exibir
        const corrected = await Promise.all(
          users.map(async (u) => {
            const { data: streak } = await supabase.rpc('get_corrected_streak', { p_user_id: u.id });
            return { ...u, streak: streak ?? u.streak };
          })
        );

        setResults(corrected);
        await persistRecentUsers(corrected);
        const checks = await Promise.all(
          corrected.map(u => fetchIsFollowing(u.id).then(f => ({ id: u.id, f })))
        );
        setFollowingSet(new Set(checks.filter(c => c.f).map(c => c.id)));
      } finally {
        setSearching(false);
      }
    }, 400);
  }, [searchUsers, fetchIsFollowing, persistRecentUsers]);

  const handleToggleFollow = useCallback(async (targetId) => {
    const wasFollowing = followingSet.has(targetId);
    setFollowingSet(prev => {
      const next = new Set(prev);
      wasFollowing ? next.delete(targetId) : next.add(targetId);
      return next;
    });
    await toggleFollow(targetId, wasFollowing);
  }, [followingSet, toggleFollow]);

  const renderItem = useCallback(({ item }) => (
    <UserSearchRow
      user={item}
      isFollowing={followingSet.has(item.id)}
      isOwnUser={item.id === currentUserId}
      onToggleFollow={() => handleToggleFollow(item.id)}
      onPress={() => openProfile(item.id)}
    />
  ), [followingSet, handleToggleFollow, openProfile, currentUserId]);

  const visibleUsers = query.trim().length >= 2 ? results : recentUsers;

  return (
    // edges={['top','bottom']} garante margem correta sem competir com notch/home indicator
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Buscar pessoas</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Campo de busca */}
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={COLORS.textSubtitle} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por @usuário..."
          placeholderTextColor={COLORS.textSubtitle}
          value={query}
          onChangeText={handleQueryChange}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => { setQuery(''); setResults([]); }}>
            <Ionicons name="close-circle" size={18} color={COLORS.textSubtitle} />
          </TouchableOpacity>
        )}
      </View>

      {/* Resultados — sem estado "hint", apenas spinner ou lista */}
      {loading || searching ? (
        <View style={styles.centerContent}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : visibleUsers.length > 0 ? (
        <FlatList
          data={visibleUsers}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={query.trim().length < 2 ? <Text style={styles.recentTitle}>Pesquisas recentes</Text> : null}
        />
      ) : query.length >= 2 ? (
        // Só mostra "não encontrado" se o usuário já digitou e não achou
        <View style={styles.centerContent}>
          <Text style={styles.emptyText}>Nenhum resultado para "{query}"</Text>
        </View>
      ) : (
        <View style={styles.centerContent}>
          <Text style={styles.emptyText}>Pesquise um usuário para ver resultados recentes aqui.</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  headerBar:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  headerTitle:  { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },

  searchBar:    { flexDirection: 'row', alignItems: 'center', margin: SPACING.md, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: COLORS.lightGray, borderRadius: RADIUS.full },
  searchInput:  { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: COLORS.textStrong, padding: 0 },

  centerContent:{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACING.xl },
  emptyText:    { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center' },
  recentTitle:   { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.textStrong, paddingHorizontal: SPACING.md, paddingTop: 4, paddingBottom: 6 },

  row:                { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray, gap: 12 },
  avatar:             { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.lightGray },
  userInfo:           { flex: 1 },
  username:           { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.textStrong },
  streak:             { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.primary, marginTop: 2 },
  followBtn:          { paddingVertical: 6, paddingHorizontal: 16, borderRadius: RADIUS.sm, backgroundColor: COLORS.primary },
  followBtnActive:    { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.lightGray },
  followBtnText:      { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.background },
  followBtnTextActive:{ color: COLORS.textStrong },
});
