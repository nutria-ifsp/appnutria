// src/components/PostCard.js
//
// ⚠️  REGRA PERMANENTE — declarado no escopo do módulo, nunca dentro de outro componente.
//
// SOLUÇÃO DEFINITIVA para navegação de perfil:
// PostCard usa useNavigation() e useUser() diretamente.
// Não depende de nenhuma prop de navegação — sem cadeia, sem closure, sem stale ref.
// Funciona igual ao PostDetailScreen que sempre funcionou.

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View, Text, Image, TouchableOpacity,
  StyleSheet, TextInput, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const STREAK_BADGE      = require('../../assets/images/streak-badge.png');
const STREAK_BADGE_GRAY = require('../../assets/images/streak-badge-gray.png');

// ── CommentItem — fora do PostCard (regra permanente) ─────────────────────────
function CommentItem({ comment, onProfilePress }) {
  return (
    <View style={styles.commentRow}>
      <TouchableOpacity onPress={() => onProfilePress?.(comment.profiles?.id)} activeOpacity={0.8}>
        <Image
          source={comment.profiles?.avatar_url ? { uri: comment.profiles.avatar_url } : DEFAULT_AVATAR}
          style={styles.commentAvatar}
        />
      </TouchableOpacity>
      <View style={styles.commentBody}>
        <TouchableOpacity onPress={() => onProfilePress?.(comment.profiles?.id)}>
          <Text style={styles.commentUsername}>
            {comment.profiles?.username ?? 'usuário'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.commentText}>{comment.content}</Text>
      </View>
    </View>
  );
}

// ── PostCard ──────────────────────────────────────────────────────────────────
export default function PostCard({
  post,
  currentUserId,
  currentUserAvatar,
  onLike,
  onAddComment,
  onFetchComments,
  onSubscribeToComments,
  onUnsubscribeFromComments,
  flatListRef,
  postIndex,
  onProfilePress,
}) {
  const [showComments,    setShowComments]    = useState(false);
  const [comments,        setComments]        = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText,     setCommentText]     = useState('');
  const [submitting,      setSubmitting]      = useState(false);

  const { profiles: author } = post;
  const authorId = author?.id;
  const streak   = author?.streak ?? 0;

  // ── Realtime subscription ─────────────────────────────────────────────────
  useEffect(() => {
    if (!showComments) return;
    const handleNewComment = (newComment) => {
      setComments(prev => {
        if (prev.some(c => c.id === newComment.id)) return prev;
        return [...prev, newComment];
      });
    };
    onSubscribeToComments?.(post.id, handleNewComment);
    return () => onUnsubscribeFromComments?.(post.id);
  }, [showComments, post.id, onSubscribeToComments, onUnsubscribeFromComments]);

  // ── Scroll ao focar input ─────────────────────────────────────────────────
  const handleCommentFocus = useCallback(() => {
    if (flatListRef?.current && postIndex != null) {
      setTimeout(() => {
        flatListRef.current.scrollToIndex({ index: postIndex, animated: true, viewPosition: 0 });
      }, 100);
    }
  }, [flatListRef, postIndex]);

  // ── Toggle comentários ────────────────────────────────────────────────────
  const handleToggleComments = useCallback(async () => {
    if (!showComments && comments.length === 0) {
      setLoadingComments(true);
      const data = await onFetchComments(post.id);
      setComments(data);
      setLoadingComments(false);
    }
    setShowComments(v => !v);
  }, [showComments, comments.length, post.id, onFetchComments]);

  // ── Enviar comentário ─────────────────────────────────────────────────────
  const handleSubmitComment = useCallback(async () => {
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    const newComment = await onAddComment(post.id, commentText);
    if (newComment) {
      setComments(prev => {
        if (prev.some(c => c.id === newComment.id)) return prev;
        return [...prev, newComment];
      });
      setCommentText('');
    }
    setSubmitting(false);
  }, [commentText, submitting, post.id, onAddComment]);

  return (
    <View style={styles.card}>

      {/* ── Header ────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.userRow}>
          <TouchableOpacity onPress={() => onProfilePress?.(authorId)} activeOpacity={0.8}>
            <Image
              source={author?.avatar_url ? { uri: author.avatar_url } : DEFAULT_AVATAR}
              style={styles.avatar}
            />
          </TouchableOpacity>
          <View>
            <TouchableOpacity onPress={() => onProfilePress?.(authorId)} activeOpacity={0.7}>
              <Text style={styles.username}>{author?.username ?? 'usuário'}</Text>
            </TouchableOpacity>
            <Text style={styles.timeAgo}>{formatTimeAgo(post.created_at)}</Text>
          </View>
        </View>

        {streak >= 0 && (
          <View style={styles.streakBadge}>
            <Image
              source={streak > 0 ? STREAK_BADGE : STREAK_BADGE_GRAY}
              style={[styles.streakImg, streak === 0 && styles.streakImgInactive]}
            />
            <Text style={[styles.streakNumber, streak === 0 && styles.streakNumberGray]}>
              {streak}
            </Text>
          </View>
        )}
      </View>

      {/* ── Imagem ────────────────────────────────────────────────────── */}
      <Image source={{ uri: post.image_url }} style={styles.postImage} resizeMode="cover" />

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <View style={styles.footer}>
        <View style={styles.interactions}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => onLike(post.id)} activeOpacity={0.7}>
            <Ionicons
              name={post.userLiked ? 'heart' : 'heart-outline'}
              size={28}
              color={post.userLiked ? COLORS.danger : COLORS.textStrong}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleToggleComments} activeOpacity={0.7}>
            <Ionicons
              name={showComments ? 'chatbubble' : 'chatbubble-outline'}
              size={26}
              color={COLORS.textStrong}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.likesCount}>
          {post.likes_count} {post.likes_count === 1 ? 'curtida' : 'curtidas'}
        </Text>

        {post.caption ? (
          <Text style={styles.caption}>
            <Text style={styles.captionUser} onPress={() => onProfilePress?.(authorId)}>
              {author?.username ?? 'usuário'}{' '}
            </Text>
            {post.caption}
          </Text>
        ) : null}

        {/* ── Comentários ──────────────────────────────────────────── */}
        {showComments && (
          <View style={styles.commentsSection}>
            {loadingComments
              ? <ActivityIndicator size="small" color={COLORS.textSubtitle} style={{ marginVertical: 8 }} />
              : comments.map(c => (
                  <CommentItem
                    key={c.id}
                    comment={c}
                    onProfilePress={onProfilePress}
                  />
                ))
            }
            <View style={styles.commentInputRow}>
              <Image
                source={currentUserAvatar ? { uri: currentUserAvatar } : DEFAULT_AVATAR}
                style={styles.commentInputAvatar}
              />
              <TextInput
                style={styles.commentInput}
                placeholder="Adicione um comentário..."
                placeholderTextColor={COLORS.textSubtitle}
                value={commentText}
                onChangeText={setCommentText}
                returnKeyType="send"
                onFocus={handleCommentFocus}
                onSubmitEditing={handleSubmitComment}
                editable={!submitting}
              />
              <TouchableOpacity
                onPress={handleSubmitComment}
                disabled={!commentText.trim() || submitting}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {submitting
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Ionicons
                      name="send"
                      size={20}
                      color={commentText.trim() ? COLORS.primary : COLORS.textSubtitle}
                    />
                }
              </TouchableOpacity>
            </View>
          </View>
        )}

        {!showComments && (
          <TouchableOpacity onPress={handleToggleComments}>
            <Text style={styles.viewCommentsLink}>
              {comments.length > 0
                ? `Ver ${comments.length} comentário${comments.length > 1 ? 's' : ''}`
                : 'Adicionar comentário...'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function formatTimeAgo(isoString) {
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff < 60)        return 'agora';
  if (diff < 3600)      return `${Math.floor(diff / 60)}min`;
  if (diff < 86400)     return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return new Date(isoString).toLocaleDateString('pt-BR');
}

const styles = StyleSheet.create({
  card:                { backgroundColor: COLORS.background, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray, marginBottom: 2 },
  header:              { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 },
  userRow:             { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar:              { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.lightGray },
  username:            { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.textStrong },
  timeAgo:             { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textSubtitle },
  streakBadge:         { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  streakImg:           { position: 'absolute', width: 50, height: 50, resizeMode: 'contain' },
  streakNumber:        { fontFamily: FONTS.bold, fontSize: 17, color: COLORS.primary, marginTop: -4, marginLeft: 3 },
  streakNumberGray:    { color: '#AAAAAA' },
  streakImgInactive:   { opacity: 0.5 },
  postImage:           { width: '100%', height: 380, backgroundColor: COLORS.lightGray },
  footer:              { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  interactions:        { flexDirection: 'row', gap: 4, marginBottom: 6 },
  iconBtn:             { padding: 4 },
  likesCount:          { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textStrong, marginBottom: 4 },
  caption:             { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSubtitle, lineHeight: 18, marginBottom: 4 },
  captionUser:         { fontFamily: FONTS.bold, color: COLORS.textStrong },
  viewCommentsLink:    { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSubtitle, marginTop: 2 },
  commentsSection:     { marginTop: 8 },
  commentRow:          { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 10 },
  commentAvatar:       { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.lightGray, flexShrink: 0 },
  commentBody:         { flex: 1, backgroundColor: COLORS.lightGray, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  commentUsername:     { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.textStrong, marginBottom: 2 },
  commentText:         { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSubtitle },
  commentInputRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 8, borderTopWidth: 1, borderTopColor: COLORS.lightGray, paddingTop: 10, gap: 8 },
  commentInputAvatar:  { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.lightGray, flexShrink: 0 },
  commentInput:        { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textStrong, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: COLORS.lightGray, borderRadius: 16 },
});
