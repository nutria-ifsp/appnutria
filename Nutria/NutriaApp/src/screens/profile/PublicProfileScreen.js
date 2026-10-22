// src/screens/profile/PublicProfileScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Exibe o perfil de OUTRO usuário.
// Se o userId recebido for o próprio usuário logado,
// redireciona imediatamente para a aba de perfil (ProfileTab).

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Dimensions, FlatList, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../../context/UserContext';
import { useTheme } from '../../context/ThemeContext';
import { useFollows } from '../../hooks/useFollows';
import { useCountVisibility, HIDDEN_COUNT } from '../../hooks/useCountVisibility';
import { useNoNumbers } from '../../hooks/useNoNumbers';
import DietBadges from '../../components/DietBadges';
import CheerModal from '../../components/CheerModal';
import { blockUser, blockConfirmText } from '../../utils/blocks';
import { supabase } from '../../../supabase';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import { FONTS, SPACING, RADIUS } from '../../theme';

const DEFAULT_AVATAR = require('../../../assets/images/avatar-default.png');
const SCREEN_WIDTH   = Dimensions.get('window').width;
const GRID_GAP       = 2;
const GRID_ITEM_SIZE = Math.floor((SCREEN_WIDTH - GRID_GAP * 2) / 3);

// ── Componentes auxiliares (fora da função principal — regra permanente) ───────

function HeaderBar({ onBack, username, onMenu }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.headerBar}>
      <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>@{username}</Text>
      <TouchableOpacity onPress={onMenu} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Mais opções">
        <Ionicons name="ellipsis-horizontal" size={22} color={colors.textStrong} />
      </TouchableOpacity>
    </View>
  );
}

function StatColumn({ count, label, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={styles.statItem} onPress={onPress} activeOpacity={onPress ? 0.7 : 1}>
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function PostGridItem({ post, onPress }) {
  const { colors } = useTheme();
  const gridStyles = useMemo(() => makeGridStyles(colors), [colors]);
  return (
    <TouchableOpacity style={gridStyles.item} onPress={() => onPress(post)} activeOpacity={0.85}>
      <Image source={{ uri: post.image_url }} style={gridStyles.img} resizeMode="cover" />
    </TouchableOpacity>
  );
}

// ── Tela principal ────────────────────────────────────────────────────────────
export default function PublicProfileScreen({ route, navigation }) {
  const { userId: targetId } = route.params;
  const { session } = useUser();
  const { isHidden } = useCountVisibility();
  const noNumbers = useNoNumbers();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const gridStyles = useMemo(() => makeGridStyles(colors), [colors]);
  const currentUserId = session?.user?.id;

  const { fetchFollowCounts, fetchIsFollowing, toggleFollow } = useFollows(currentUserId);

  const [targetProfile, setTargetProfile]  = useState(null);
  const [posts,         setPosts]          = useState([]);
  const [followCounts,  setFollowCounts]   = useState({ followers: 0, following: 0 });
  const [isFollowing,   setIsFollowing]    = useState(false);
  const [loadingProfile,setLoadingProfile] = useState(true);
  const [followLoading, setFollowLoading]  = useState(false);
  const [cheerOpen,     setCheerOpen]      = useState(false);   // "Torcer": incentivo rápido

  // ── Menu do perfil: bloquear (silencioso: a pessoa não é avisada) ────────────
  const handleMenu = () => {
    Alert.alert(`@${targetProfile?.username ?? ''}`, undefined, [
      {
        text: 'Bloquear',
        style: 'destructive',
        onPress: () => Alert.alert(`Bloquear @${targetProfile?.username ?? 'usuário'}?`, blockConfirmText, [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Bloquear',
            style: 'destructive',
            onPress: async () => {
              const { ok } = await blockUser(targetId);
              if (ok) navigation.goBack();
              else Alert.alert('Não foi possível bloquear', 'Tente novamente em instantes.');
            },
          },
        ]),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  // ── Redireciona se for o próprio usuário ──────────────────────────────────
  useEffect(() => {
    if (targetId === currentUserId) {
      // Não exibe o PublicProfile para si mesmo — vai para a aba de perfil
      navigation.navigate('TabsRoot', { switchTab: 'profile' });
      return;
    }
    loadAll();
  }, [targetId]);

  const loadAll = async () => {
    setLoadingProfile(true);
    await Promise.all([ loadProfile(), loadPosts(), loadFollowData() ]);
    setLoadingProfile(false);
  };

  const loadProfile = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, goal, streak, calorie_target, last_streak_update, full_name, hide_my_counts, diets')
      .eq('id', targetId)
      .single();

    if (data) {
      // Corrige streak via RPC antes de exibir — garante valor real
      const { data: correctedStreak } = await supabase
        .rpc('get_corrected_streak', { p_user_id: targetId });

      setTargetProfile({ ...data, streak: correctedStreak ?? data.streak });
    }
  };

  const loadPosts = async () => {
    const { data } = await supabase
      .from('posts')
      .select('id, image_url, likes_count, created_at')
      .eq('user_id', targetId)
      .order('created_at', { ascending: false });
    setPosts(data ?? []);
  };

  const loadFollowData = async () => {
    const [counts, following] = await Promise.all([
      fetchFollowCounts(targetId),
      fetchIsFollowing(targetId),
    ]);
    setFollowCounts(counts);
    setIsFollowing(following);
  };

  // ── Seguir / Deixar de seguir (otimista) ─────────────────────────────────
  const handleToggleFollow = useCallback(async () => {
    setFollowLoading(true);
    const wasFollowing = isFollowing;
    setIsFollowing(!wasFollowing);
    setFollowCounts(prev => ({
      ...prev,
      followers: wasFollowing ? prev.followers - 1 : prev.followers + 1,
    }));
    await toggleFollow(targetId, wasFollowing);
    setFollowLoading(false);
  }, [isFollowing, targetId, toggleFollow]);

  // ── Ao clicar em post: abre o feed scrollado até aquele post ─────────────
  const handlePostPress = useCallback((post) => {
    navigation.navigate('PostDetail', { postId: post.id });
  }, [navigation]);

  if (loadingProfile) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!targetProfile) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.loader}>
          <Text style={styles.errorText}>Perfil não encontrado.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <HeaderBar
        onBack={() => navigation.goBack()}
        username={targetProfile.username}
        onMenu={handleMenu}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

        {/* ── Avatar + stats ────────────────────────────────────────── */}
        <View style={styles.profileHeader}>
          {/* Avatar clicável — mas é perfil de outro, então não faz nada extra */}
          <Image
            source={targetProfile.avatar_url ? { uri: targetProfile.avatar_url } : DEFAULT_AVATAR}
            style={styles.avatar}
          />
          <View style={styles.statsRow}>
            <StatColumn count={posts.length} label="Posts" />
            <StatColumn
              count={isHidden(targetProfile) ? HIDDEN_COUNT : followCounts.followers}
              label="Seguidores"
              onPress={() => navigation.navigate('FollowList', {
                userId: targetId,
                type: 'followers',
                username: targetProfile.username,
              })}
            />
            <StatColumn
              count={isHidden(targetProfile) ? HIDDEN_COUNT : followCounts.following}
              label="Seguindo"
              onPress={() => navigation.navigate('FollowList', {
                userId: targetId,
                type: 'following',
                username: targetProfile.username,
              })}
            />
          </View>
        </View>

        {/* ── Info ──────────────────────────────────────────────────── */}
        <View style={styles.infoBlock}>
          {targetProfile.full_name ? (
            <Text style={styles.fullName}>{targetProfile.full_name}</Text>
          ) : null}
          <Text style={styles.username}>@{targetProfile.username}</Text>
          <DietBadges diets={targetProfile.diets} profile style={{ marginTop: 6 }} />
          {targetProfile.streak > 0 && (
            <Text style={styles.streak}>🔥 {noNumbers ? 'Em sequência' : `${targetProfile.streak} dias em sequência`}</Text>
          )}
          {targetProfile.goal && (
            <Text style={styles.goal}>
              {GOAL_LABELS[targetProfile.goal] ?? targetProfile.goal}
            </Text>
          )}
        </View>

        {/* ── Botão Seguir / Seguindo ───────────────────────────────── */}
        <View style={styles.followBtnContainer}>
          <TouchableOpacity
            style={[styles.followBtn, isFollowing && styles.followBtnActive]}
            onPress={handleToggleFollow}
            disabled={followLoading}
            activeOpacity={0.8}
          >
            {followLoading
              ? <ActivityIndicator size="small" color={isFollowing ? colors.textStrong : '#FFF'} />
              : <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
                  {isFollowing ? 'Seguindo' : 'Seguir'}
                </Text>
            }
          </TouchableOpacity>
          {isFollowing && (
            <TouchableOpacity style={styles.cheerBtn} onPress={() => setCheerOpen(true)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Torcer por esta pessoa">
              <Ionicons name="heart-outline" size={16} color={colors.primary} />
              <Text style={styles.cheerBtnText}>Torcer</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Grid de posts ─────────────────────────────────────────── */}
        <FlatList
          data={posts}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <PostGridItem post={item} onPress={handlePostPress} />}
          numColumns={3}
          scrollEnabled={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={posts.length === 0 ? styles.noPosts : gridStyles.grid}
          ListEmptyComponent={(
            <View style={styles.noPosts}>
              <Text style={styles.noPostsText}>Nenhuma postagem ainda.</Text>
            </View>
          )}
        />

      </ScrollView>

      <CheerModal
        recipient={cheerOpen && targetProfile ? { id: targetId, username: targetProfile.username } : null}
        senderId={currentUserId}
        onClose={() => setCheerOpen(false)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container:          { flex: 1, backgroundColor: colors.background },
  loader:             { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText:          { fontFamily: FONTS.regular, fontSize: 15, color: colors.textSubtitle },

  headerBar:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle:        { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },

  profileHeader:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingTop: SPACING.lg, paddingBottom: SPACING.sm, gap: SPACING.lg },
  avatar:             { width: 86, height: 86, borderRadius: 43, borderWidth: 3, borderColor: colors.primary, backgroundColor: colors.lightGray },
  statsRow:           { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly' },
  statItem:           { alignItems: 'center' },
  statCount:          { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong },
  statLabel:          { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 2 },

  infoBlock:          { paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm },
  fullName:           { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, marginBottom: 1 },
  username:           { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle },
  streak:             { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary, marginTop: 2 },
  goal:               { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: 2 },

  followBtnContainer: { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.md, marginBottom: SPACING.md },
  cheerBtn:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 16, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: colors.primary },
  cheerBtnText:       { fontFamily: FONTS.bold, fontSize: 14, color: colors.primary },
  followBtn:          { flex: 1, backgroundColor: colors.primary, paddingVertical: 9, borderRadius: RADIUS.sm, alignItems: 'center' },
  followBtnActive:    { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.lightGray },
  followBtnText:      { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
  followBtnTextActive:{ color: colors.textStrong },

  noPosts:            { width: '100%', alignItems: 'center', paddingVertical: SPACING.xl },
  noPostsText:        { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle },
});

const makeGridStyles = (colors) => StyleSheet.create({
  grid: { paddingHorizontal: GRID_GAP, paddingTop: GRID_GAP },
  item: { width: GRID_ITEM_SIZE, height: GRID_ITEM_SIZE, marginRight: GRID_GAP, marginBottom: GRID_GAP },
  img:  { width: '100%', height: '100%', backgroundColor: colors.lightGray },
});
