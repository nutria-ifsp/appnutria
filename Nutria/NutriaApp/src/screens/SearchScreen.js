// src/screens/SearchScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Ponto 2: remove hint de "2 caracteres" — exibe resultados silenciosamente.
// Ponto 3: SafeAreaView com edges para margem correta topo e baixo.

import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, Image, TextInput, TouchableOpacity,
  StyleSheet, FlatList, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { supabase } from '../../supabase';
import { useFollows } from '../hooks/useFollows';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');

function UserSearchRow({ user, isFollowing, onToggleFollow, onPress }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.8}>
      <Image source={user.avatar_url ? { uri: user.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
      <View style={styles.userInfo}>
        <Text style={styles.username}>@{user.username}</Text>
        {user.streak > 0 && (
          <Text style={styles.streak}>🔥 {user.streak} dias</Text>
        )}
      </View>
      <TouchableOpacity
        style={[styles.followBtn, isFollowing && styles.followBtnActive]}
        onPress={onToggleFollow}
        activeOpacity={0.8}
      >
        <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
          {isFollowing ? 'Seguindo' : 'Seguir'}
        </Text>
      </TouchableOpacity>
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
  const debounceTimer = useRef(null);

  const handleQueryChange = useCallback((text) => {
    setQuery(text);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (text.trim().length < 2) {
      setResults([]);
      return;
    }

    debounceTimer.current = setTimeout(async () => {
      const users = await searchUsers(text);

      // Corrige streak de cada resultado via RPC antes de exibir
      const corrected = await Promise.all(
        users.map(async (u) => {
          const { data: streak } = await supabase.rpc('get_corrected_streak', { p_user_id: u.id });
          return { ...u, streak: streak ?? u.streak };
        })
      );

      setResults(corrected);
      const checks = await Promise.all(
        corrected.map(u => fetchIsFollowing(u.id).then(f => ({ id: u.id, f })))
      );
      setFollowingSet(new Set(checks.filter(c => c.f).map(c => c.id)));
    }, 400);
  }, [searchUsers, fetchIsFollowing]);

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
      onToggleFollow={() => handleToggleFollow(item.id)}
      onPress={() => navigation.navigate('PublicProfile', { userId: item.id })}
    />
  ), [followingSet, handleToggleFollow, navigation]);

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
      {loading ? (
        <View style={styles.centerContent}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : results.length > 0 ? (
        <FlatList
          data={results}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      ) : query.length >= 2 ? (
        // Só mostra "não encontrado" se o usuário já digitou e não achou
        <View style={styles.centerContent}>
          <Text style={styles.emptyText}>Nenhum resultado para "{query}"</Text>
        </View>
      ) : null}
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
