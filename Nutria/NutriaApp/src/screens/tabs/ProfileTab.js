// src/screens/tabs/ProfileTab.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.

import React, { useEffect, useState } from 'react';
import { Dimensions } from 'react-native';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../../context/UserContext';
import { useAuth } from '../../hooks/useAuth';
import { useFollows } from '../../hooks/useFollows';
import { useStreakValidation } from '../../hooks/useStreakValidation';
import StreakLostPopup from '../../components/StreakLostPopup';
import { supabase } from '../../../supabase';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme';

const DEFAULT_AVATAR = require('../../../assets/images/avatar-default.png');

// ── PostGridItem ──────────────────────────────────────────────────────────────
function PostGridItem({ post, onPress }) {
  return (
    <TouchableOpacity style={gridStyles.item} onPress={() => onPress(post)} activeOpacity={0.85}>
      <Image source={{ uri: post.image_url }} style={gridStyles.img} resizeMode="cover" />
    </TouchableOpacity>
  );
}

// ── StatColumn ────────────────────────────────────────────────────────────────
function StatColumn({ count, label, onPress }) {
  return (
    <TouchableOpacity style={styles.statItem} onPress={onPress} activeOpacity={onPress ? 0.7 : 1} disabled={!onPress}>
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── StreakBadge ───────────────────────────────────────────────────────────────
// Sempre visível — laranja se ativo, cinza se streak = 0 (incentivo ao retorno)
function StreakBadge({ streak }) {
  const active = streak > 0;
  return (
    <View style={[styles.streakRow, !active && styles.streakRowInactive]}>
      <Ionicons
        name="flame"
        size={16}
        color={active ? COLORS.primary : '#BBBBBB'}
      />
      <Text style={[styles.streakText, !active && styles.streakTextInactive]}>
        {active
          ? `${streak} ${streak === 1 ? 'dia' : 'dias'} em sequência`
          : 'Nenhuma sequência ativa — poste hoje!'}
      </Text>
    </View>
  );
}

// ── ProfileTab ────────────────────────────────────────────────────────────────
export default function ProfileTab({ navigation }) {
  const { profile, session } = useUser();
  const { signOut }          = useAuth();
  const { fetchFollowCounts } = useFollows(session?.user?.id);
  const { validateStreak, showStreakPopup, dismissStreakPopup } = useStreakValidation();

  const [userPosts,    setUserPosts]    = useState([]);
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 });
  const [postsLoading, setPostsLoading] = useState(true);

  useEffect(() => {
    if (!session?.user?.id) return;
    fetchUserPosts(session.user.id);
    loadFollowCounts(session.user.id);
    // Validação on-entry — verifica se o streak deve ser zerado
    validateStreak();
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
      {/* ── Avatar + stats ────────────────────────────────────────────── */}
      <View style={styles.profileHeader}>
        <Image
          source={profile?.avatar_url ? { uri: profile.avatar_url } : DEFAULT_AVATAR}
          style={styles.avatar}
        />
        <View style={styles.statsRow}>
          <StatColumn count={userPosts.length} label="Posts" />
          <StatColumn
            count={followCounts.followers}
            label="Seguidores"
            onPress={() => navigation.navigate('FollowList', { userId, type: 'followers', username: profile?.username ?? '' })}
          />
          <StatColumn
            count={followCounts.following}
            label="Seguindo"
            onPress={() => navigation.navigate('FollowList', { userId, type: 'following', username: profile?.username ?? '' })}
          />
        </View>
      </View>

      {/* ── Info ──────────────────────────────────────────────────────── */}
      <View style={styles.infoBlock}>
        <Text style={styles.username}>@{profile?.username ?? '...'}</Text>

        {/* Streak sempre visível — laranja ou cinza */}
        <StreakBadge streak={streak} />

        <Text style={styles.goalText}>
          <Text style={styles.goalLabel}>Objetivo: </Text>{goalLabel}
        </Text>
        {profile?.calorie_target > 0 && (
          <Text style={styles.calorieText}>
            Meta: <Text style={styles.calorieValue}>{profile.calorie_target} kcal/dia</Text>
          </Text>
        )}
      </View>

      {/* ── Botões de ação ────────────────────────────────────────────── */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnOutline]} onPress={() => navigation?.navigate('Goal')} activeOpacity={0.8}>
          <Text style={styles.actionBtnOutlineText}>Alterar Objetivo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPremium]} activeOpacity={0.8} onPress={() => Alert.alert('Em breve', 'Tela Premium chegando na próxima entrega!')}>
          <Ionicons name="star-outline" size={14} color="#FFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnPremiumText}>Assinar Premium</Text>
        </TouchableOpacity>
      </View>

      {/* ── Grid de posts ─────────────────────────────────────────────── */}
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
              <PostGridItem key={post.id} post={post} onPress={(p) => navigation.navigate('PostDetail', { postId: p.id })} />
            ))}
          </View>
        )}
      </View>

      {/* ── Popup de streak perdida ──────────────────────────────────── */}
      <StreakLostPopup visible={showStreakPopup} onDismiss={dismissStreakPopup} />

      {/* ── Logout ────────────────────────────────────────────────────── */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
        <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
        <Text style={styles.logoutText}>Sair da conta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// Largura exata do item do grid: (largura da tela - gap entre 3 colunas) / 3
const GRID_ITEM_SIZE = Math.floor((Dimensions.get('window').width - 4) / 3);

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

  streakRow:         { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  streakRowInactive: { opacity: 0.6 },
  streakText:        { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.primary },
  streakTextInactive:{ fontFamily: FONTS.regular, fontSize: 13, color: '#BBBBBB' },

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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingHorizontal: 0 },
  item: { width: GRID_ITEM_SIZE, height: GRID_ITEM_SIZE },
  img:  { width: '100%', height: '100%', backgroundColor: COLORS.lightGray },
});
