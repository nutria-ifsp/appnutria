// src/screens/tabs/ProfileTab.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.

import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../../context/UserContext';
import { useAuth } from '../../hooks/useAuth';
import { useFollows } from '../../hooks/useFollows';
import { supabase } from '../../../supabase';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme';

const DEFAULT_AVATAR = 'https://i.imgur.com/lOsEl90.png';

// ── PostGridItem clicável ─────────────────────────────────────────────────────
function PostGridItem({ post, onPress }) {
  return (
    <TouchableOpacity style={gridStyles.item} onPress={() => onPress(post)} activeOpacity={0.85}>
      <Image source={{ uri: post.image_url }} style={gridStyles.img} resizeMode="cover" />
    </TouchableOpacity>
  );
}

// ── StatColumn clicável (para seguindo/seguidores) ────────────────────────────
function StatColumn({ count, label, onPress }) {
  return (
    <TouchableOpacity
      style={styles.statItem}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── Tela principal ────────────────────────────────────────────────────────────
export default function ProfileTab({ navigation }) {
  const { profile, session } = useUser();
  const { signOut }          = useAuth();
  const { fetchFollowCounts } = useFollows(session?.user?.id);

  const [userPosts,     setUserPosts]     = useState([]);
  const [followCounts,  setFollowCounts]  = useState({ followers: 0, following: 0 });
  const [postsLoading,  setPostsLoading]  = useState(true);

  useEffect(() => {
    if (!session?.user?.id) return;
    fetchUserPosts(session.user.id);
    loadFollowCounts(session.user.id);
  }, [session?.user?.id]);

  const fetchUserPosts = async (userId) => {
    setPostsLoading(true);
    const { data } = await supabase
      .from('posts')
      .select('id, image_url, likes_count, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    setUserPosts(data ?? []);
    setPostsLoading(false);
  };

  const loadFollowCounts = async (userId) => {
    const counts = await fetchFollowCounts(userId);
    setFollowCounts(counts);
  };

  const handleLogout = () => {
    Alert.alert('Sair da conta', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: async () => await signOut() },
    ]);
  };

  const goalLabel = GOAL_LABELS[profile?.goal] ?? '—';
  const streak    = profile?.streak ?? 0;
  const userId    = session?.user?.id;

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      {/* ── Avatar + stats inline (estilo Instagram) ─────────────────── */}
      <View style={styles.profileHeader}>
        <Image
          source={{ uri: profile?.avatar_url ?? DEFAULT_AVATAR }}
          style={styles.avatar}
        />
        <View style={styles.statsRow}>
          <StatColumn count={userPosts.length} label="Posts" />
          <StatColumn
            count={followCounts.followers}
            label="Seguidores"
            onPress={() => navigation.navigate('FollowList', {
              userId,
              type: 'followers',
              username: profile?.username ?? '',
            })}
          />
          <StatColumn
            count={followCounts.following}
            label="Seguindo"
            onPress={() => navigation.navigate('FollowList', {
              userId,
              type: 'following',
              username: profile?.username ?? '',
            })}
          />
        </View>
      </View>

      {/* ── Info ─────────────────────────────────────────────────────── */}
      <View style={styles.infoBlock}>
        <Text style={styles.username}>@{profile?.username ?? '...'}</Text>
        {streak > 0 && (
          <View style={styles.streakRow}>
            <Text style={styles.streakEmoji}>🔥</Text>
            <Text style={styles.streakText}>{streak} dias em sequência</Text>
          </View>
        )}
        <Text style={styles.goalText}>
          <Text style={styles.goalLabel}>Objetivo: </Text>{goalLabel}
        </Text>
        {profile?.calorie_target > 0 && (
          <Text style={styles.calorieText}>
            Meta: <Text style={styles.calorieValue}>{profile.calorie_target} kcal/dia</Text>
          </Text>
        )}
      </View>

      {/* ── Botões de ação ───────────────────────────────────────────── */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionBtnOutline]}
          onPress={() => navigation?.navigate('Goal')}
          activeOpacity={0.8}
        >
          <Text style={styles.actionBtnOutlineText}>Alterar Objetivo</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionBtnPremium]}
          activeOpacity={0.8}
          onPress={() => Alert.alert('Em breve', 'Tela Premium chegando na próxima entrega!')}
        >
          <Ionicons name="star-outline" size={14} color="#FFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnPremiumText}>Assinar Premium</Text>
        </TouchableOpacity>
      </View>

      {/* ── Grid de posts clicável ───────────────────────────────────── */}
      <View style={styles.postsSection}>
        <Text style={styles.sectionTitle}>Minhas Postagens</Text>
        {postsLoading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : userPosts.length === 0 ? (
          <View style={styles.noPostsContainer}>
            <Text style={styles.noPostsEmoji}>📷</Text>
            <Text style={styles.noPostsText}>Nenhuma postagem ainda.</Text>
          </View>
        ) : (
          <View style={gridStyles.grid}>
            {userPosts.map(post => (
              <PostGridItem
                key={post.id}
                post={post}
                onPress={(p) => navigation.navigate('PostDetail', { postId: p.id })}
              />
            ))}
          </View>
        )}
      </View>

      {/* ── Logout ───────────────────────────────────────────────────── */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
        <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
        <Text style={styles.logoutText}>Sair da conta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },

  profileHeader:{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingTop: SPACING.lg, paddingBottom: SPACING.sm, gap: SPACING.lg },
  avatar:       { width: 86, height: 86, borderRadius: 43, borderWidth: 3, borderColor: COLORS.primary, backgroundColor: COLORS.lightGray },
  statsRow:     { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly' },
  statItem:     { alignItems: 'center' },
  statCount:    { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textStrong },
  statLabel:    { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSubtitle, marginTop: 2 },

  infoBlock:    { paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm },
  username:     { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.textStrong, marginBottom: 4 },
  streakRow:    { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  streakEmoji:  { fontSize: 14 },
  streakText:   { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.primary },
  goalText:     { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSubtitle, marginBottom: 2 },
  goalLabel:    { fontFamily: FONTS.bold, color: COLORS.textStrong },
  calorieText:  { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSubtitle },
  calorieValue: { fontFamily: FONTS.bold, color: COLORS.primary },

  actionsRow:           { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingHorizontal: SPACING.md, marginBottom: SPACING.md, marginTop: SPACING.xs },
  actionBtn:            { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 14, borderRadius: RADIUS.sm },
  actionBtnOutline:     { borderWidth: 1, borderColor: COLORS.lightGray, backgroundColor: COLORS.background },
  actionBtnOutlineText: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.textStrong },
  actionBtnPremium:     { backgroundColor: '#3A1C9C' },
  actionBtnPremiumText: { fontFamily: FONTS.bold, fontSize: 13, color: '#FFF' },

  postsSection:     { paddingHorizontal: SPACING.xs },
  sectionTitle:     { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.textStrong, textAlign: 'center', marginBottom: SPACING.sm, paddingHorizontal: SPACING.sm },
  noPostsContainer: { alignItems: 'center', paddingVertical: SPACING.xl },
  noPostsEmoji:     { fontSize: 40, marginBottom: SPACING.sm },
  noPostsText:      { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle },

  logoutBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: SPACING.xl, marginBottom: SPACING.lg, paddingVertical: SPACING.sm },
  logoutText: { fontFamily: FONTS.medium, fontSize: 15, color: COLORS.danger },
});

const gridStyles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  item: { width: '33.1%', aspectRatio: 1 },
  img:  { width: '100%', height: '100%', backgroundColor: COLORS.lightGray },
});
