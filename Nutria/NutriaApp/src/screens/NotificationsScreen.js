// src/screens/NotificationsScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Lista de notificações do usuário (curtidas, comentários, menções, seguidores e
// mensagens de grupo). Tocar numa notificação marca como lida e leva à origem.
// O estado (lista, não lidas, tempo real) vive em NotificationsContext.

import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, Image, TouchableOpacity, FlatList,
  StyleSheet, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationsContext';
import { supabase } from '../../supabase';
import { FONTS, SPACING } from '../theme';
import { getReaction } from '../utils/reactions';
import { getGoalType } from '../utils/weeklyGoals';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');

const alertUnavailable = () =>
  Alert.alert('Conteúdo indisponível', 'Esse conteúdo não está mais disponível.');

// Texto da ação, depois do "@username" em negrito
function describe(n) {
  switch (n.type) {
    case 'like':          return 'curtiu seu post';
    case 'recipe_made':   return 'fez sua receita';
    case 'reaction': {
      // content guarda o tipo da reação
      const r = getReaction(n.content);
      return r ? `reagiu com ${r.emoji} ao seu post` : 'reagiu ao seu post';
    }
    case 'comment_like':  return 'curtiu seu comentário';
    case 'comment':       return 'comentou no seu post';
    case 'reply':         return 'respondeu seu comentário';
    case 'mention':       return n.comment_id ? 'mencionou você em um comentário' : 'mencionou você em um post';
    case 'follow':        return 'começou a seguir você';
    case 'goal_completed': return getGoalType(n.content).doneText;   // content = qual meta fechou
    case 'cheer':         return 'mandou uma torcida pra você';   // content = texto da torcida
    case 'streak_milestone': return `Você chegou a ${n.content} dias de ofensiva! 🔥`;   // content = dias do marco
    case 'group_message': return `enviou uma mensagem em ${n.group?.name ?? 'um grupo'}`;
    default:              return 'interagiu com você';
  }
}

// Ícone do selo no canto do avatar, por tipo
function badgeFor(type, colors) {
  switch (type) {
    case 'like':
    case 'comment_like':  return { name: 'heart',        color: colors.danger };
    case 'reaction':      return { name: 'happy',        color: colors.primary };
    case 'recipe_made':   return { name: 'book',         color: colors.primary };
    case 'cheer':         return { name: 'heart',        color: colors.primary };
    case 'streak_milestone': return { name: 'flame',     color: colors.primary };
    case 'comment':       return { name: 'chatbubble',   color: colors.primary };
    case 'reply':         return { name: 'arrow-undo',   color: colors.primary };
    case 'mention':       return { name: 'at',           color: colors.primary };
    case 'follow':        return { name: 'person-add',   color: colors.secondary };
    case 'group_message': return { name: 'people',       color: colors.primary };
    default:              return { name: 'notifications', color: colors.primary };
  }
}

// Só mostra o trecho quando ele agrega algo (curtida em post e follow não têm texto)
const showsSnippet = (n) => !!n.content && n.type !== 'like' && n.type !== 'follow';

function formatTimeAgo(isoString) {
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff < 60)        return 'agora';
  if (diff < 3600)      return `${Math.floor(diff / 60)}min`;
  if (diff < 86400)     return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return new Date(isoString).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

// ── Item da lista ─────────────────────────────────────────────────────────────
const NotificationRow = React.memo(function NotificationRow({ item, onPress, onDelete }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const badge = badgeFor(item.type, colors);
  const isGoal = item.type === 'goal_completed';

  return (
    <TouchableOpacity
      style={[styles.row, !item.read && styles.rowUnread]}
      onPress={() => onPress(item)}
      activeOpacity={0.7}
    >
      {isGoal ? (
        <View style={[styles.avatar, styles.goalIcon]}>
          <Ionicons name="trophy" size={22} color="#FFFFFF" />
        </View>
      ) : (
        <View style={styles.avatarWrap}>
          <Image
            source={item.actor?.avatar_url ? { uri: item.actor.avatar_url } : DEFAULT_AVATAR}
            style={styles.avatar}
          />
          <View style={styles.typeBadge}>
            <Ionicons name={badge.name} size={11} color={badge.color} />
          </View>
        </View>
      )}

      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={2}>
          {isGoal ? (
            <Text style={styles.username}>Meta da semana concluída!</Text>
          ) : (
            <Text style={styles.username}>@{item.actor?.username ?? 'alguém'}</Text>
          )}
          {' '}{describe(item)}
        </Text>
        {showsSnippet(item) && (
          <Text style={styles.snippet} numberOfLines={1}>{item.content}</Text>
        )}
        <Text style={styles.time}>{formatTimeAgo(item.created_at)}</Text>
      </View>

      {!item.read && <View style={styles.unreadDot} />}

      <TouchableOpacity
        onPress={() => onDelete(item.id)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={styles.deleteBtn}
      >
        <Ionicons name="trash-outline" size={18} color={colors.textSubtitle} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
});

function EmptyState({ loading }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (loading) {
    return (
      <View style={styles.empty}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <Ionicons name="notifications-off-outline" size={56} color={colors.textSubtitle} />
      <Text style={styles.emptyTitle}>Nenhuma notificação</Text>
      <Text style={styles.emptySubtitle}>
        Curtidas, comentários, menções e novos seguidores aparecem aqui.
      </Text>
    </View>
  );
}

function ListFooter({ loadingMore }) {
  const { colors } = useTheme();
  if (!loadingMore) return <View style={{ height: 24 }} />;
  return <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />;
}

// ── Tela ──────────────────────────────────────────────────────────────────────
export default function NotificationsScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const {
    notifications, unreadCount, loading, loadingMore,
    refresh, fetchMore, markRead, markAllRead, remove, clearAll,
  } = useNotifications();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  // Marca como lida e leva ao conteúdo de origem
  const handlePress = useCallback(async (n) => {
    markRead(n.id);

    if (n.type === 'goal_completed') {
      navigation.navigate('Goals');
      return;
    }

    if (n.type === 'streak_milestone') {
      navigation.navigate('TabsRoot', { switchTab: 'profile', switchNonce: Date.now(), profileSection: 'progress', profileNonce: Date.now() });
      return;
    }

    if (n.type === 'follow' || n.type === 'cheer') {
      if (n.actor?.id) navigation.navigate('PublicProfile', { userId: n.actor.id });
      else alertUnavailable();
      return;
    }

    if (n.type === 'group_message') {
      // `group` vem null se o grupo foi apagado
      if (n.group?.id) navigation.navigate('GroupChat', { group: n.group });
      else alertUnavailable();
      return;
    }

    // like / comment_like / comment / mention → post (pode ter sido excluído)
    if (n.post_id == null) { alertUnavailable(); return; }
    const { data: post } = await supabase.from('posts').select('id').eq('id', n.post_id).maybeSingle();
    // Com comment_id (comentário, resposta, menção ou curtida em comentário), o post
    // abre com os comentários abertos e rola até ele. push: sempre uma tela nova.
    if (post) navigation.push('PostDetail', { postId: n.post_id, commentId: n.comment_id ?? undefined });
    else alertUnavailable();
  }, [markRead, navigation]);

  const handleClearAll = useCallback(() => {
    Alert.alert(
      'Limpar notificações',
      'Apagar todas as suas notificações? Essa ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Limpar', style: 'destructive', onPress: clearAll },
      ]
    );
  }, [clearAll]);

  const renderItem = useCallback(({ item }) => (
    <NotificationRow item={item} onPress={handlePress} onDelete={remove} />
  ), [handlePress, remove]);

  const keyExtractor = useCallback((item) => item.id, []);
  const hasItems = notifications.length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notificações</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={markAllRead}
            disabled={unreadCount === 0}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          >
            <Ionicons
              name="checkmark-done"
              size={22}
              color={unreadCount > 0 ? colors.primary : colors.border}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleClearAll}
            disabled={!hasItems}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={hasItems ? colors.textStrong : colors.border}
            />
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        onEndReached={fetchMore}
        onEndReachedThreshold={0.4}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        ListEmptyComponent={<EmptyState loading={loading} />}
        ListFooterComponent={<ListFooter loadingMore={loadingMore} />}
        contentContainerStyle={hasItems ? undefined : styles.emptyList}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:          { flex: 1, backgroundColor: colors.background },
  header:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle:   { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },

  row:           { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SPACING.md, paddingVertical: 12 },
  rowUnread:     { backgroundColor: colors.primary + '14' },
  avatarWrap:    { width: 46, height: 46 },
  goalIcon:      { alignItems: 'center', justifyContent: 'center', backgroundColor: '#379A51' },
  avatar:        { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.lightGray },
  typeBadge:     { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  body:          { flex: 1 },
  text:          { fontFamily: FONTS.regular, fontSize: 14, color: colors.textStrong, lineHeight: 19 },
  username:      { fontFamily: FONTS.bold },
  snippet:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: 2 },
  time:          { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 3 },
  unreadDot:     { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  deleteBtn:     { padding: 4 },

  emptyList:     { flexGrow: 1 },
  empty:         { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 8 },
  emptyTitle:    { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong, marginTop: 8 },
  emptySubtitle: { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', lineHeight: 20 },
});
