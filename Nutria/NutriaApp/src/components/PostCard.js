// src/components/PostCard.js
//
// ⚠️  REGRA PERMANENTE — declarado no escopo do módulo, nunca dentro de outro componente.

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, Image, TouchableOpacity, ScrollView,
  StyleSheet, TextInput, ActivityIndicator,
  Alert, Modal, Pressable, Animated, Share,
  KeyboardAvoidingView, Platform, FlatList, useWindowDimensions,
} from 'react-native';

import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import LIKE_ANIM from '../../assets/animations/like.json';
import { FONTS } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useSavedPosts } from '../context/SavedPostsContext';
import { supabase } from '../../supabase';
import { blockUser, blockConfirmText } from '../utils/blocks';
import { getPostShareUrl } from '../utils/shareLinks';
import { getPostImages } from '../utils/postImages';
import { useNavigation } from '@react-navigation/native';
import { applySuggestion } from '../utils/mentions';
import { groupComments } from '../utils/comments';
import { getMealType } from '../utils/mealTypes';
import MealTypeChips from './MealTypeChips';
import FoodGroupChips from './FoodGroupChips';
import PlateSummary from './PlateSummary';
import MealNutritionSummary from './MealNutritionSummary';
import DietChips from './DietChips';
import DietBadges from './DietBadges';
import CollapsibleSection, { markedLabel } from './CollapsibleSection';
import RecipeBlock from './RecipeBlock';
import RecipeLinkField from './RecipeLinkField';
import RecipeLinkLine from './RecipeLinkLine';
import RecipeFields from './RecipeFields';
import { draftFromRecipe, validateRecipeDraft, recipePayload } from '../utils/postTypes';
import { normalizeDiets } from '../utils/diets';
import { normalizeGroups } from '../utils/foodGroups';
import { emitPostUpdated } from '../utils/postEvents';
import MentionText from './MentionText';
import LikesListModal from './LikesListModal';
import ReactionPicker from './ReactionPicker';
import { getReaction, topReactions, totalReactions } from '../utils/reactions';
import { useCountVisibility } from '../hooks/useCountVisibility';
import { useNoNumbers } from '../hooks/useNoNumbers';
import MentionSuggestions, { useMentionSuggestions } from './MentionSuggestions';

const DEFAULT_AVATAR    = require('../../assets/images/avatar-default.png');
const STREAK_BADGE      = require('../../assets/images/streak-badge.png');
const STREAK_BADGE_GRAY = require('../../assets/images/streak-badge-gray.png');

// Curtidas dos comentários de um post, numa query só: { [commentId]: { count, liked } }
// (comentários sem curtida ficam fora do mapa — o PostCard assume 0/false)
async function fetchCommentLikes(commentIds, userId) {
  if (!commentIds.length) return {};
  const { data, error } = await supabase
    .from('comment_likes')
    .select('comment_id, user_id')
    .in('comment_id', commentIds);
  if (error) { console.warn('PostCard.fetchCommentLikes:', error.message); return {}; }
  const map = {};
  for (const row of data ?? []) {
    const entry = map[row.comment_id] ?? (map[row.comment_id] = { count: 0, liked: false });
    entry.count += 1;
    if (row.user_id === userId) entry.liked = true;
  }
  return map;
}

// ── CommentItem — fora do PostCard (regra permanente) ─────────────────────────
function CommentItem({
  comment, isReply, highlighted, onReply, onProfilePress, currentUserId,
  onDelete, likeCount, liked, onToggleLike, hideCount,
}) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isOwn = comment.profiles?.id === currentUserId || comment.user_id === currentUserId;

  // Feedback de toque: enquanto o dedo segura o comentário próprio, o balão escurece um
  // pouco (no modo escuro, clareia, que é o que dá contraste). Só depois de ~120 ms
  // parado, para um toque rápido (ex.: em "Responder") não piscar o balão.
  const [pressing, setPressing] = useState(false);
  const pressTimer = useRef(null);
  const startPress = useCallback(() => {
    if (!isOwn) return;
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => setPressing(true), 120);
  }, [isOwn]);
  const endPress = useCallback(() => {
    clearTimeout(pressTimer.current);
    setPressing(false);
  }, []);
  useEffect(() => () => clearTimeout(pressTimer.current), []);
  const pressedBg = isDark ? '#383838' : '#E2E2E2';

  // Segurar o toque no próprio comentário abre uma mensagem com a opção de excluir —
  // sem ícone sempre visível, para não excluir sem querer. (Se o comentário tiver
  // respostas, o onDelete ainda pede uma segunda confirmação avisando delas.)
  const openOptions = useCallback(() => {
    if (!isOwn) return;
    endPress();
    Alert.alert('Comentário', 'O que você quer fazer com este comentário?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir comentário', style: 'destructive', onPress: () => onDelete(comment.id) },
    ]);
  }, [isOwn, endPress, onDelete, comment.id]);

  return (
    <View style={[styles.commentRow, isReply && styles.commentRowReply]}>
      <TouchableOpacity onPress={() => onProfilePress?.(comment.profiles?.id)} activeOpacity={0.8}>
        <Image
          source={comment.profiles?.avatar_url ? { uri: comment.profiles.avatar_url } : DEFAULT_AVATAR}
          style={isReply ? styles.commentAvatarReply : styles.commentAvatar}
        />
      </TouchableOpacity>
      <Pressable
        style={[styles.commentBody, { flex: 1 }, highlighted && styles.commentHighlight, pressing && { backgroundColor: pressedBg }]}
        onPressIn={startPress}
        onPressOut={endPress}
        onLongPress={isOwn ? openOptions : undefined}
        delayLongPress={350}
        accessibilityHint={isOwn ? 'Segure para ver as opções do comentário' : undefined}
      >
        <TouchableOpacity onPress={() => onProfilePress?.(comment.profiles?.id)} onLongPress={isOwn ? openOptions : undefined} delayLongPress={350} onPressIn={startPress} onPressOut={endPress}>
          <Text style={styles.commentUsername}>
            {comment.profiles?.username ?? 'usuário'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.commentText}>
          <MentionText text={comment.content} onProfilePress={onProfilePress} />
        </Text>
        <TouchableOpacity
          onPress={() => onReply(comment)}
          onLongPress={isOwn ? openOptions : undefined}
          delayLongPress={350}
          onPressIn={startPress}
          onPressOut={endPress}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 12 }}
          style={styles.replyLinkBtn}
        >
          <Text style={styles.replyLink}>Responder</Text>
        </TouchableOpacity>
      </Pressable>
      <TouchableOpacity
        onPress={() => onToggleLike(comment.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.commentLikeBtn}
        activeOpacity={0.7}
      >
        <Ionicons
          name={liked ? 'heart' : 'heart-outline'}
          size={16}
          color={liked ? colors.danger : colors.textSubtitle}
        />
        {!hideCount && likeCount > 0 && <Text style={styles.commentLikeCount}>{likeCount}</Text>}
      </TouchableOpacity>
    </View>
  );
}

// ── Denúncia de post ──────────────────────────────────────────────────────────
// Motivos curtos de propósito — lista longa polui a tela e reduz a chance
// de a pessoa completar a denúncia.
const REPORT_REASONS = [
  { value: 'spam',               label: 'Spam ou propaganda' },
  { value: 'conteudo_impropio',  label: 'Conteúdo impróprio ou ofensivo' },
  { value: 'assedio_bullying',   label: 'Assédio ou bullying' },
  { value: 'fora_do_tema',       label: 'Não relacionado à alimentação saudável' },
  { value: 'outro',              label: 'Outro motivo' },
];

// ── ReportModal — fora do PostCard (regra permanente) ──────────────────────────
function ReportModal({ visible, onClose, onSubmit, submitting }) {
  const { colors } = useTheme();
  const reportStyles = useMemo(() => makeReportStyles(colors), [colors]);
  const [reason,      setReason]      = useState(null);
  const [description, setDescription] = useState('');

  // Reseta o formulário sempre que o modal é reaberto
  useEffect(() => {
    if (visible) {
      setReason(null);
      setDescription('');
    }
  }, [visible]);

  const handleSubmit = () => {
    if (!reason || submitting) return;
    onSubmit(reason, description.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <View style={reportStyles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={reportStyles.sheet}>
            <View style={reportStyles.handle} />
            <Text style={reportStyles.title}>Denunciar post</Text>
            <Text style={reportStyles.subtitle}>Por que você está denunciando esta publicação?</Text>

            {REPORT_REASONS.map(r => {
              const active = reason === r.value;
              return (
                <TouchableOpacity
                  key={r.value}
                  style={reportStyles.reasonRow}
                  onPress={() => setReason(r.value)}
                  activeOpacity={0.7}
                >
                  <View style={[reportStyles.radio, active && reportStyles.radioActive]}>
                    {active && <View style={reportStyles.radioDot} />}
                  </View>
                  <Text style={reportStyles.reasonLabel}>{r.label}</Text>
                </TouchableOpacity>
              );
            })}

            <TextInput
              style={reportStyles.descInput}
              placeholder="Descreva com mais detalhes (opcional)"
              placeholderTextColor={colors.textSubtitle}
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={280}
              returnKeyType="done"
              blurOnSubmit
            />

            <View style={reportStyles.actions}>
              <TouchableOpacity style={reportStyles.cancelBtn} onPress={onClose} disabled={submitting}>
                <Text style={reportStyles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[reportStyles.submitBtn, !reason && reportStyles.submitBtnDisabled]}
                onPress={handleSubmit}
                disabled={!reason || submitting}
                activeOpacity={0.85}
              >
                {submitting
                  ? <ActivityIndicator size="small" color="#FFF" />
                  : <Text style={reportStyles.submitText}>Enviar denúncia</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── EditCaptionModal — fora do PostCard (regra permanente) ─────────────────────
function EditCaptionModal({ visible, isRecipePost, initialRecipe, initialLink, initialCaption, initialMealType, initialFoodGroups, initialDiets, onClose, onSubmit, submitting }) {
  const { colors } = useTheme();
  const reportStyles = useMemo(() => makeReportStyles(colors), [colors]);
  const [text, setText] = useState('');
  const [mealType, setMealType] = useState(null);
  const [foodGroups, setFoodGroups] = useState([]);
  const [diets, setDiets] = useState([]);
  const [recipeDraft, setRecipeDraft] = useState(() => draftFromRecipe(null));
  const [recipeLink, setRecipeLink] = useState(null);   // refeição: receita com que foi feita

  // Recarrega a legenda, o tipo e os grupos atuais sempre que o modal é reaberto
  useEffect(() => {
    if (visible) {
      setText(initialCaption ?? '');
      setMealType(initialMealType ?? null);
      setFoodGroups(normalizeGroups(initialFoodGroups));
      setDiets(normalizeDiets(initialDiets));
      setRecipeDraft(draftFromRecipe(initialRecipe));
      setRecipeLink(initialLink ?? null);
    }
  }, [visible, initialCaption, initialMealType, initialFoodGroups, initialDiets, initialRecipe, initialLink]);

  const unchanged =
    text.trim() === (initialCaption ?? '').trim() &&
    mealType === (initialMealType ?? null) &&
    foodGroups.join(',') === normalizeGroups(initialFoodGroups).join(',') &&
    diets.join(',') === normalizeDiets(initialDiets).join(',') &&
    (recipeLink?.id ?? null) === (initialLink?.id ?? null) &&
    (!isRecipePost || JSON.stringify(recipePayload(recipeDraft)) === JSON.stringify(recipePayload(draftFromRecipe(initialRecipe))));

  const handleSave = () => {
    if (isRecipePost) {
      const problem = validateRecipeDraft(recipeDraft);
      if (problem) { Alert.alert('Receita incompleta', problem); return; }
    }
    onSubmit({ caption: text.trim(), mealType, foodGroups, diets, recipe: isRecipePost ? recipeDraft : undefined, recipeLink: isRecipePost ? undefined : recipeLink });
  };
  const suggestions = useMentionSuggestions(text);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <View style={reportStyles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={reportStyles.sheet}>
            <View style={reportStyles.handle} />
            <Text style={reportStyles.title}>Editar post</Text>

            <TextInput
              style={[reportStyles.descInput, { minHeight: 100 }]}
              placeholder="Escreva uma legenda..."
              placeholderTextColor={colors.textSubtitle}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={300}
              autoFocus
            />
            <MentionSuggestions items={suggestions} onSelect={(item) => setText(prev => applySuggestion(prev, item))} />

            <ScrollView style={{ maxHeight: isRecipePost ? 360 : 280 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {isRecipePost ? (
                <RecipeFields value={recipeDraft} onChange={setRecipeDraft} disabled={submitting} />
              ) : (
              <>
              <CollapsibleSection title="Tipo de refeição" summary={getMealType(mealType)?.label} defaultOpen={false}>
                <MealTypeChips value={mealType} onChange={setMealType} disabled={submitting} />
              </CollapsibleSection>
              <CollapsibleSection title="Grupos alimentares" summary={markedLabel(foodGroups.length)} defaultOpen={false}>
                <FoodGroupChips value={foodGroups} onChange={setFoodGroups} disabled={submitting} />
              </CollapsibleSection>
              </>
              )}
              <CollapsibleSection title={isRecipePost ? 'Esta receita atende a...' : 'Esta refeição atende a...'} summary={markedLabel(diets.length)} defaultOpen={false}>
                <DietChips value={diets} onChange={setDiets} disabled={submitting} />
              </CollapsibleSection>
              {!isRecipePost && (
                <CollapsibleSection title="Feita com uma receita" summary={recipeLink?.title} defaultOpen={false}>
                  <RecipeLinkField value={recipeLink} onChange={setRecipeLink} disabled={submitting} />
                </CollapsibleSection>
              )}
            </ScrollView>

            <View style={reportStyles.actions}>
              <TouchableOpacity style={reportStyles.cancelBtn} onPress={onClose} disabled={submitting}>
                <Text style={reportStyles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[reportStyles.submitBtn, unchanged && reportStyles.submitBtnDisabled]}
                onPress={handleSave}
                disabled={unchanged || submitting}
                activeOpacity={0.85}
              >
                {submitting
                  ? <ActivityIndicator size="small" color="#FFF" />
                  : <Text style={reportStyles.submitText}>Salvar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── PostCard ──────────────────────────────────────────────────────────────────
export default function PostCard({
  post,
  currentUserId,
  currentUserAvatar,
  onLike,
  onReact,
  onAddComment,
  onFetchComments,
  onSubscribeToComments,
  onUnsubscribeFromComments,
  flatListRef,
  postIndex,
  onProfilePress,
  onDeletePost,
  focusCommentId,          // abre os comentários e destaca esse comentário (vindo de notificação)
  onFocusCommentLayout,    // recebe o y do comentário dentro do card, para a tela rolar até ele
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [showComments,    setShowComments]    = useState(false);
  const [comments,        setComments]        = useState([]);
  // Respostas: threads abertas ({ [idDaRaiz]: true }), a quem estou respondendo e o destaque
  const [expandedThreads, setExpandedThreads] = useState({});
  const [replyTo,         setReplyTo]         = useState(null);   // { rootId, userId, username }
  const [highlightId,     setHighlightId]     = useState(null);
  const rootRef          = useRef(null);
  const commentRefs      = useRef({});
  const commentInputRef  = useRef(null);
  const knownCommentIds  = useRef(new Set());
  const focusStartedRef  = useRef(false);
  const focusDoneRef     = useRef(false);
  const focusTimers      = useRef([]);
  const [commentLikes,    setCommentLikes]    = useState({});
  const pendingCommentLikes = useRef(new Set());
  const [loadingComments, setLoadingComments] = useState(false);
  const [menuVisible,     setMenuVisible]     = useState(false);
  const [blockedLocal,    setBlockedLocal]    = useState(false);   // autor bloqueado: o post some da lista
  const [menuPos,         setMenuPos]         = useState({ top: 0, right: 0 });
  const [showHeart,       setShowHeart]       = useState(false);
  const [lottieKey,       setLottieKey]       = useState(0);
  const [isZooming,       setIsZooming]       = useState(false);
  const [commentsCount,   setCommentsCount]   = useState(0);
  const [commentText,     setCommentText]     = useState('');
  const commentMentionUsers = useMentionSuggestions(commentText);
  const [submitting,      setSubmitting]      = useState(false);
  const [reportVisible,   setReportVisible]   = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [imageIndex,      setImageIndex]      = useState(0);
  const [editVisible,     setEditVisible]     = useState(false);
  const [editSubmitting,  setEditSubmitting]  = useState(false);
  // Legenda editada localmente — evita depender de cada tela refazer o fetch.
  const [editedCaption,   setEditedCaption]   = useState(null);
  const caption = editedCaption !== null ? editedCaption : post.caption;
  // Tipo de refeição editado localmente (undefined = ainda vale o do post)
  const [editedMealType,  setEditedMealType]  = useState(undefined);
  const mealType = editedMealType !== undefined ? editedMealType : (post.meal_type ?? null);
  const meal = getMealType(mealType);
  // Grupos do prato editados localmente (undefined = ainda vale o do post)
  const [editedFoodGroups, setEditedFoodGroups] = useState(undefined);
  const foodGroups = editedFoodGroups !== undefined ? editedFoodGroups : normalizeGroups(post.food_groups);
  // Dietas que o post atende, editadas localmente (undefined = ainda vale a do post)
  const [editedDiets, setEditedDiets] = useState(undefined);
  // Post de receita: dados da receita (editados localmente, undefined = ainda vale o do post)
  const recipePost = post.post_type === 'recipe';
  const achievementPost = post.post_type === 'achievement';
  const [editedRecipe, setEditedRecipe] = useState(undefined);
  // Receita ligada a esta refeição (undefined = ainda vale a do post; null = sem vínculo)
  const [editedLink, setEditedLink] = useState(undefined);
  const postLink = post.linked?.recipe
    ? { id: post.linked.id, title: post.linked.recipe.title, author: post.linked.profiles?.username ?? '' }
    : null;
  const recipeLink = editedLink !== undefined ? editedLink : postLink;
  const linkRemoved = editedLink === undefined && !postLink && !!post.recipe_removed;
  const recipe = editedRecipe !== undefined ? editedRecipe : post.recipe;
  const diets = editedDiets !== undefined ? editedDiets : normalizeDiets(post.diets);
  const navigation = useNavigation();
  const { isSaved, toggleSave } = useSavedPosts();
  const saved = isSaved(post.id);
  // Ocultar contagens: some o número de curtidas/comentários (para mim, ou se o autor
  // escondeu os dele para os outros). Quem curtiu e quem comentou continua visível.
  const { isHidden } = useCountVisibility();
  const noNumbers = useNoNumbers();
  const hideCounts = isHidden(post.profiles);
  const [listMode, setListMode] = useState(null);   // null | 'likes' | 'reactions'

  useEffect(() => { setEditedCaption(null); }, [post.caption]);
  useEffect(() => { setEditedMealType(undefined); }, [post.meal_type]);

  // Todos os usos do PostCard ocupam a largura inteira da tela.
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const images = useMemo(() => getPostImages(post), [post.image_url, post.image_urls]);
  const isCarousel = images.length > 1;

  const menuBtnRef   = useRef(null);
  const lastTapRef   = useRef(0);
  const likeAnim     = useRef(new Animated.Value(1)).current;
  const reactBtnRef  = useRef(null);
  const reactAnim    = useRef(new Animated.Value(1)).current;
  const [pickerAnchor, setPickerAnchor] = useState(null);
  const myReaction = post.userReaction ?? null;
  const saveAnim     = useRef(new Animated.Value(1)).current;
  const commentsAnim = useRef(new Animated.Value(0)).current;
  const imageScale   = useRef(new Animated.Value(1)).current;
  const translateX   = useRef(new Animated.Value(0)).current;
  const translateY   = useRef(new Animated.Value(0)).current;

  const { profiles: author } = post;
  const authorId  = author?.id;
  const streak    = author?.streak ?? 0;
  const isOwnPost = authorId === currentUserId;

  // ── Realtime subscription ─────────────────────────────────────────────────
  // Ids já presentes, para o realtime não duplicar nem contar duas vezes
  useEffect(() => {
    knownCommentIds.current = new Set(comments.map(c => c.id));
  }, [comments]);

  useEffect(() => {
    if (!showComments) return;
    const handleNewComment = (newComment) => {
      if (knownCommentIds.current.has(newComment.id)) return;
      knownCommentIds.current.add(newComment.id);
      setComments(prev => [...prev, newComment]);   // respostas entram na thread da raiz
      setCommentsCount(prev => prev + 1);
    };
    onSubscribeToComments?.(post.id, handleNewComment);
    return () => onUnsubscribeFromComments?.(post.id);
  }, [showComments, post.id, onSubscribeToComments, onUnsubscribeFromComments]);

  // ── Vindo de uma notificação: abre os comentários, abre a thread e rola até o comentário ──
  // Outro comentário para focar (ex.: segundo toque num push do mesmo post): recomeça
  useEffect(() => {
    focusStartedRef.current = false;
    focusDoneRef.current = false;
  }, [focusCommentId]);

  useEffect(() => {
    if (!focusCommentId || focusStartedRef.current) return;
    focusStartedRef.current = true;
    (async () => {
      setLoadingComments(true);
      const data = await onFetchComments(post.id);
      setComments(data ?? []);
      setCommentsCount(data?.length ?? 0);
      setCommentLikes(await fetchCommentLikes((data ?? []).map(c => c.id), currentUserId));
      setLoadingComments(false);
      setShowComments(true);
    })();
  }, [focusCommentId, post.id, onFetchComments, currentUserId]);

  useEffect(() => {
    if (!focusCommentId || focusDoneRef.current || loadingComments || !showComments) return;
    focusDoneRef.current = true;
    const target = comments.find(c => c.id === focusCommentId);
    if (!target) return;   // comentário apagado: os comentários ficam abertos e pronto
    if (target.parent_id) {
      setExpandedThreads(prev => ({ ...prev, [target.parent_id]: true }));
    }
    setHighlightId(target.id);
    // Espera a thread abrir e o layout assentar antes de medir
    focusTimers.current.push(setTimeout(() => {
      commentRefs.current[target.id]?.measureLayout?.(
        rootRef.current,
        (_x, y) => onFocusCommentLayout?.(y),
        () => {}
      );
    }, 400));
    focusTimers.current.push(setTimeout(() => setHighlightId(null), 3500));
  }, [focusCommentId, comments, loadingComments, showComments, onFocusCommentLayout]);

  useEffect(() => () => { focusTimers.current.forEach(clearTimeout); }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { count } = await supabase
        .from('comments')
        .select('id', { count: 'exact', head: true })
        .eq('post_id', post.id);
      if (alive) setCommentsCount(count ?? 0);
    })();
    return () => { alive = false; };
  }, [post.id]);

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
      setCommentsCount(data?.length ?? 0);
      setCommentLikes(await fetchCommentLikes((data ?? []).map(c => c.id), currentUserId));
      setLoadingComments(false);
    }
    setShowComments(v => !v);
  }, [showComments, comments.length, post.id, onFetchComments, currentUserId]);

  // ── Curtir comentário (otimista; reverte se o banco recusar) ──────────────
  const handleToggleCommentLike = useCallback(async (commentId) => {
    // Ignora toques enquanto a curtida anterior desse comentário não terminou
    if (pendingCommentLikes.current.has(commentId)) return;
    pendingCommentLikes.current.add(commentId);

    const before = commentLikes[commentId] ?? { count: 0, liked: false };
    const after  = { count: Math.max(0, before.count + (before.liked ? -1 : 1)), liked: !before.liked };
    setCommentLikes(prev => ({ ...prev, [commentId]: after }));

    try {
      const query = before.liked
        ? supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', currentUserId)
        : supabase.from('comment_likes').insert({ comment_id: commentId, user_id: currentUserId });
      const { error } = await query;
      if (error) throw error;
    } catch (err) {
      console.warn('PostCard.toggleCommentLike:', err.message);
      setCommentLikes(prev => ({ ...prev, [commentId]: before }));
    } finally {
      pendingCommentLikes.current.delete(commentId);
    }
  }, [commentLikes, currentUserId]);

  // ── Enviar comentário ─────────────────────────────────────────────────────
  const handleSubmitComment = useCallback(async () => {
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    // Resposta: parent_id é sempre a raiz da thread; reply_to_user_id, quem foi respondido
    const reply = replyTo ? { parentId: replyTo.rootId, replyToUserId: replyTo.userId } : undefined;
    const newComment = await onAddComment(post.id, commentText, reply);
    if (newComment) {
      knownCommentIds.current.add(newComment.id);
      setComments(prev => (prev.some(c => c.id === newComment.id) ? prev : [...prev, newComment]));
      setCommentsCount(prev => prev + 1);
      setCommentText('');
      if (replyTo) {
        setExpandedThreads(prev => ({ ...prev, [replyTo.rootId]: true }));
        setReplyTo(null);
      }
    } else {
      Alert.alert('Não foi possível enviar', 'Tente novamente em instantes.');
    }
    setSubmitting(false);
  }, [commentText, submitting, post.id, onAddComment, replyTo]);

  // ── Responder a um comentário ─────────────────────────────────────────────
  // Responder uma resposta mantém o mesmo nível (parent_id = raiz) e já insere o @
  // da pessoa respondida no texto.
  const handleStartReply = useCallback((comment) => {
    const username = comment.profiles?.username;
    const rootId   = comment.parent_id ?? comment.id;
    setReplyTo({ rootId, userId: comment.profiles?.id ?? comment.user_id, username });
    setCommentText(username ? `@${username} ` : '');
    setExpandedThreads(prev => ({ ...prev, [rootId]: true }));
    setTimeout(() => commentInputRef.current?.focus(), 50);
  }, []);

  const handleCancelReply = useCallback(() => {
    // Só limpa o texto se for apenas o @ inserido automaticamente
    setCommentText(prev => (replyTo && prev.trim() === `@${replyTo.username}` ? '' : prev));
    setReplyTo(null);
  }, [replyTo]);

  const toggleThread = useCallback((rootId) => {
    setExpandedThreads(prev => ({ ...prev, [rootId]: !prev[rootId] }));
  }, []);

  // ── Excluir post ──────────────────────────────────────────────────────────
  const handleDeletePost = useCallback(() => {
    setMenuVisible(false);
    Alert.alert(
      'Excluir post',
      'Tem certeza que deseja excluir esta publicação? Essa ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('posts').delete().eq('id', post.id);
            onDeletePost?.(post.id);
          },
        },
      ]
    );
  }, [post.id, onDeletePost]);

  // ── Editar legenda ────────────────────────────────────────────────────────
  const handleOpenEdit = useCallback(() => {
    setMenuVisible(false);
    setEditVisible(true);
  }, []);

  // A trigger do banco reescreve as hashtags do post quando a legenda muda.
  const handleSubmitEdit = useCallback(async ({ caption: newCaption, mealType: newMealType, foodGroups: newGroups, diets: newDiets, recipe: newRecipeDraft, recipeLink: newLink }) => {
    if (editSubmitting) return;
    setEditSubmitting(true);
    try {
      const value = newCaption || null;
      // .select() permite detectar update bloqueado por RLS (0 linhas, sem erro)
      const { data, error } = await supabase
        .from('posts')
        .update(newRecipeDraft
          ? { caption: value, diets: newDiets?.length ? newDiets : null, recipe: recipePayload(newRecipeDraft) }
          : { caption: value, meal_type: newMealType ?? null, food_groups: newGroups?.length ? newGroups : null, diets: newDiets?.length ? newDiets : null, recipe_post_id: newLink?.id ?? null })
        .eq('id', post.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error('Não foi possível editar este post.');
      setEditedCaption(value ?? '');
      setEditedMealType(newMealType ?? null);
      setEditedFoodGroups(normalizeGroups(newGroups));
      setEditedDiets(normalizeDiets(newDiets));
      if (newRecipeDraft) setEditedRecipe(recipePayload(newRecipeDraft));
      else setEditedLink(newLink ?? null);
      // Avisa as outras telas (o perfil recalcula a meta da semana com os grupos novos)
      emitPostUpdated({
        id: post.id,
        caption: value,
        meal_type: newMealType ?? null,
        food_groups: newGroups?.length ? newGroups : null,
        diets: newDiets?.length ? newDiets : null,
        ...(newRecipeDraft ? { recipe: recipePayload(newRecipeDraft) } : { recipe_post_id: newLink?.id ?? null }),
      });
      setEditVisible(false);
    } catch (err) {
      Alert.alert('Erro ao editar', err.message ?? 'Tente novamente.');
    } finally {
      setEditSubmitting(false);
    }
  }, [post.id, editSubmitting]);

  // ── Bloquear o autor (silencioso: ele não é avisado) ───────────────────────
  const handleBlockAuthor = useCallback(() => {
    setMenuVisible(false);
    Alert.alert(`Bloquear @${author?.username ?? 'usuário'}?`, blockConfirmText, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Bloquear',
        style: 'destructive',
        onPress: async () => {
          const { ok } = await blockUser(authorId);
          if (ok) setBlockedLocal(true);
          else Alert.alert('Não foi possível bloquear', 'Tente novamente em instantes.');
        },
      },
    ]);
  }, [author?.username, authorId]);

  // ── Denunciar post ────────────────────────────────────────────────────────
  const handleOpenReport = useCallback(() => {
    setMenuVisible(false);
    setReportVisible(true);
  }, []);

  const handleSubmitReport = useCallback(async (reason, description) => {
    if (reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const { error } = await supabase.from('reports').insert({
        post_id:     post.id,
        reporter_id: currentUserId,
        reason,
        description: description || null,
        // Snapshot textual do post no momento da denúncia — continua
        // disponível na Central de Denúncias mesmo depois que o post
        // (e a imagem) forem removidos pela moderação.
        post_author_username: author?.username ?? null,
        post_caption:          post.caption ?? null,
      });

      if (error) {
        if (error.code === '23505') {
          // unique_violation — já denunciou este post antes
          setReportVisible(false);
          Alert.alert(
            'Você já denunciou este post',
            'Nossa equipe já foi notificada e está avaliando.'
          );
        } else {
          Alert.alert('Não foi possível enviar', 'Tente novamente em instantes.');
        }
        return;
      }

      setReportVisible(false);
      Alert.alert(
        'Denúncia enviada',
        'Obrigado por ajudar a manter o Nutria seguro. Nossa equipe vai analisar.'
      );
    } catch (err) {
      Alert.alert('Não foi possível enviar', 'Tente novamente em instantes.');
    } finally {
      setReportSubmitting(false);
    }
  }, [post.id, currentUserId, reportSubmitting]);

  // ── Excluir comentário ────────────────────────────────────────────────────
  // Com respostas, elas são apagadas junto (ON DELETE CASCADE no banco), então
  // pede confirmação avisando isso.
  const handleDeleteComment = useCallback((commentId) => {
    const replyCount = comments.filter(c => c.parent_id === commentId).length;

    const doDelete = async () => {
      // .select() devolve as linhas apagadas: sem ele, uma exclusão barrada pela RLS volta
      // com 0 linhas e sem erro, e o comentário sumia da tela mas continuava no banco.
      const { data, error } = await supabase.from('comments').delete().eq('id', commentId).select('id');
      if (error || !data || data.length === 0) {
        Alert.alert('Não foi possível excluir', 'Tente novamente em instantes.');
        return;
      }
      setComments(prev => prev.filter(c => c.id !== commentId && c.parent_id !== commentId));
      setCommentsCount(prev => Math.max(0, prev - 1 - replyCount));
      setReplyTo(prev => (prev?.rootId === commentId ? null : prev));
    };

    if (replyCount === 0) { doDelete(); return; }
    Alert.alert(
      'Excluir comentário',
      `Este comentário tem ${replyCount} ${replyCount === 1 ? 'resposta' : 'respostas'}, que também ${replyCount === 1 ? 'será apagada' : 'serão apagadas'}. Deseja continuar?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: doDelete },
      ]
    );
  }, [comments]);

  // ── Curtida com animação de pulso ─────────────────────────────────────────
  const handleLikePress = useCallback(() => {
    onLike(post.id);
    likeAnim.setValue(0.7);
    Animated.spring(likeAnim, {
      toValue: 1, useNativeDriver: true,
      tension: 200, friction: 5,
    }).start();
  }, [post.id, onLike, likeAnim]);

  // Reações com significado: o ícone ao lado do coração abre as opções num toque só
  const handleReactPress = useCallback(() => {
    reactBtnRef.current?.measureInWindow((x, y) => setPickerAnchor({ x, y }));
  }, []);

  const handlePickReaction = useCallback((key) => {
    setPickerAnchor(null);
    onReact?.(post.id, key);
    reactAnim.setValue(0.7);
    Animated.spring(reactAnim, {
      toValue: 1, useNativeDriver: true,
      tension: 200, friction: 5,
    }).start();
  }, [post.id, onReact, reactAnim]);

  // ── Salvar / remover dos salvos (estado compartilhado, otimista) ───────────
  const handleSavePress = useCallback(async () => {
    saveAnim.setValue(0.7);
    Animated.spring(saveAnim, {
      toValue: 1, useNativeDriver: true,
      tension: 200, friction: 5,
    }).start();
    const ok = await toggleSave(post.id);
    if (!ok) Alert.alert('Não foi possível salvar', 'Tente novamente em instantes.');
  }, [post.id, toggleSave, saveAnim]);

  // ── Compartilhar post — link público (deep link com fallback) ─────────────
  const handleShare = useCallback(async () => {
    const url = getPostShareUrl(post.id);
    try {
      await Share.share({
        message: `Olha esse post no Nutria! ${url}`,
        url, // usado pelo share sheet no iOS; no Android o link já vai no message
      });
    } catch {
      // usuário cancelou o share sheet — nada a fazer
    }
  }, [post.id]);

  // ── Toggle comentários com animação ───────────────────────────────────────
  const handleToggleCommentsAnimated = useCallback(() => {
    handleToggleComments();
    Animated.sequence([
      Animated.timing(commentsAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
      Animated.spring(commentsAnim, { toValue: 0, useNativeDriver: true, tension: 200, friction: 5 }),
    ]).start();
  }, [handleToggleComments, commentsAnim]);

  // ── Double tap: like ──────────────────────────────────────────────────────
  const handleImagePress = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      setLottieKey(k => k + 1);
      setShowHeart(true);
      if (!post.userLiked) onLike(post.id);
    } else {
      lastTapRef.current = now;
    }
  }, [post.userLiked, post.id, onLike]);

  // ── Snap-back compartilhado entre pinch e pan ────────────────────────────
  const snapBack = useCallback(() => {
    setIsZooming(false);
    Animated.parallel([
      Animated.spring(imageScale, { toValue: 1, tension: 180, friction: 7, useNativeDriver: true }),
      Animated.spring(translateX,  { toValue: 0, tension: 180, friction: 7, useNativeDriver: true }),
      Animated.spring(translateY,  { toValue: 0, tension: 180, friction: 7, useNativeDriver: true }),
    ]).start();
  }, [imageScale, translateX, translateY]);

  // ── Pinch: escala — só ativa com 2 dedos, não compete com scroll de 1 dedo ─
  // onStart (e não onBegin): onBegin dispara em qualquer toque de 1 dedo, e o
  // setIsZooming re-renderizava o card trocando zIndex/overflow no meio do
  // toque — isso cancelava o scroll horizontal do carrossel de fotos.
  const pinchGesture = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => setIsZooming(true))
    .onUpdate((e) => {
      imageScale.setValue(Math.max(1, Math.min(5, e.scale)));
    })
    .onFinalize(snapBack);

  // ── Pan com 2 dedos: arrasta enquanto segura o zoom ───────────────────────
  const panGesture = Gesture.Pan()
    .minPointers(2)
    .runOnJS(true)
    .onUpdate((e) => {
      translateX.setValue(e.translationX);
      translateY.setValue(e.translationY);
    })
    .onFinalize(snapBack);

  // Pinch e Pan rodam simultaneamente com os 2 dedos na tela
  const zoomGesture = Gesture.Simultaneous(pinchGesture, panGesture);

  // Threads de comentários: raiz + respostas (um nível), em ordem cronológica
  const threads = useMemo(() => groupComments(comments), [comments]);

  // Função de render (não componente): cada linha vai num View com ref, que o foco
  // vindo de notificação usa para medir a posição do comentário.
  const renderComment = (c, isReply) => (
    <View key={c.id} ref={(el) => { commentRefs.current[c.id] = el; }} collapsable={false}>
      <CommentItem
        comment={c}
        isReply={isReply}
        highlighted={highlightId === c.id}
        onReply={handleStartReply}
        onProfilePress={onProfilePress}
        currentUserId={currentUserId}
        onDelete={handleDeleteComment}
        likeCount={commentLikes[c.id]?.count ?? 0}
        liked={commentLikes[c.id]?.liked ?? false}
        onToggleLike={handleToggleCommentLike}
        hideCount={isHidden(c.profiles)}
      />
    </View>
  );

  if (blockedLocal) return null;

  return (
    <View ref={rootRef} collapsable={false} style={[styles.card, isZooming && styles.cardZooming]}>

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
            <View style={styles.timeRow}>
              <Text style={styles.timeAgo}>{formatTimeAgo(post.created_at)}</Text>
              {recipePost && (
                <View style={styles.mealPill}>
                  <Ionicons name="book-outline" size={11} color={colors.primary} />
                  <Text style={styles.mealPillText}>Receita</Text>
                </View>
              )}
              {achievementPost && (
                <View style={styles.mealPill}>
                  <Ionicons name="trophy-outline" size={11} color={colors.primary} />
                  <Text style={styles.mealPillText}>Conquista</Text>
                </View>
              )}
              {meal && !recipePost && !achievementPost && (
                <TouchableOpacity
                  style={styles.mealPill}
                  onPress={() => navigation.push('FilteredPosts', { mealType: meal.key })}
                  activeOpacity={0.7}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                >
                  <Ionicons name={meal.icon} size={11} color={colors.primary} />
                  <Text style={styles.mealPillText}>{meal.label}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        <View style={styles.headerRight}>
          {streak >= 0 && (
            <View style={styles.streakBadge}>
              <Image
                source={streak > 0 ? STREAK_BADGE : STREAK_BADGE_GRAY}
                style={[styles.streakImg, streak === 0 && styles.streakImgInactive]}
              />
              {!noNumbers && (
                <Text style={[styles.streakNumber, streak === 0 && styles.streakNumberGray]}>
                  {streak}
                </Text>
              )}
            </View>
          )}
          <View>
            <TouchableOpacity
              ref={menuBtnRef}
              onPress={() => {
                menuBtnRef.current?.measure((fx, fy, w, h, px, py) => {
                  // O menu tem até 2 opções (~120px); a barra de navegação ocupa o rodapé: sem espaço, abre para cima
                  const MENU_HEIGHT = 120;
                  const NAV_BAR = 110;
                  const below = py + h + 4;
                  setMenuPos({ top: below + MENU_HEIGHT > screenHeight - NAV_BAR ? Math.max(8, py - MENU_HEIGHT - 4) : below, right: 12 });
                  setMenuVisible(true);
                });
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ padding: 4 }}
            >
              <Ionicons name="ellipsis-vertical" size={18} color={colors.textSubtitle} />
            </TouchableOpacity>
            <Modal
              visible={menuVisible}
              transparent
              animationType="fade"
              onRequestClose={() => setMenuVisible(false)}
            >
              <Pressable style={styles.postMenuBackdrop} onPress={() => setMenuVisible(false)}>
                <View style={[styles.postMenu, { top: menuPos.top, right: menuPos.right }]}>
                  {isOwnPost ? (
                    <>
                      {!achievementPost && (
                      <TouchableOpacity style={styles.postMenuItem} onPress={handleOpenEdit}>
                        <Ionicons name="create-outline" size={16} color={colors.textStrong} />
                        <Text style={[styles.postMenuItemText, { color: colors.textStrong }]}>Editar post</Text>
                      </TouchableOpacity>
                      )}
                      <TouchableOpacity style={styles.postMenuItem} onPress={handleDeletePost}>
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        <Text style={styles.postMenuItemText}>Excluir post</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TouchableOpacity style={styles.postMenuItem} onPress={handleOpenReport}>
                        <Ionicons name="flag-outline" size={16} color={colors.textStrong} />
                        <Text style={[styles.postMenuItemText, { color: colors.textStrong }]}>Denunciar post</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.postMenuItem} onPress={handleBlockAuthor}>
                        <Ionicons name="ban-outline" size={16} color={colors.danger} />
                        <Text style={styles.postMenuItemText}>Bloquear @{author?.username ?? 'usuário'}</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </Pressable>
            </Modal>
          </View>
        </View>
      </View>

      {/* ── Imagem: pinch para zoom, double tap para like ─────────────── */}
      {/*
          GestureDetector (RNGH nativo) envolve o Animated.View.
          Gesture.Pinch() só ativa com 2 dedos — toques únicos passam direto
          para o Pressable interno sem interferência.
          isZooming eleva o zIndex da imagem acima do footer enquanto ampliada.
      */}
      <GestureDetector gesture={zoomGesture}>
        <Animated.View
          style={[
            styles.imageWrapper,
            { transform: [{ scale: imageScale }, { translateX }, { translateY }] },
            isZooming && styles.imageWrapperZooming,
          ]}
        >
          {isCarousel ? (
            <FlatList
              data={images}
              keyExtractor={(uri, i) => `${i}-${uri}`}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              getItemLayout={(_, i) => ({ length: screenWidth, offset: screenWidth * i, index: i })}
              onMomentumScrollEnd={(e) => {
                setImageIndex(Math.round(e.nativeEvent.contentOffset.x / screenWidth));
              }}
              renderItem={({ item: uri }) => (
                <Pressable onPress={handleImagePress} style={{ width: screenWidth }}>
                  <Image source={{ uri }} style={[styles.postImage, { width: screenWidth }]} resizeMode="cover" />
                </Pressable>
              )}
            />
          ) : (
            <Pressable onPress={handleImagePress}>
              <Image source={{ uri: images[0] }} style={styles.postImage} resizeMode="cover" />
            </Pressable>
          )}
          {showHeart && (
            <LottieView
              key={lottieKey}
              source={LIKE_ANIM}
              autoPlay
              loop={false}
              pointerEvents="none"
              style={styles.heartOverlay}
              onAnimationFinish={() => setShowHeart(false)}
            />
          )}
        </Animated.View>
      </GestureDetector>

      {isCarousel && (
        <View style={styles.dotsRow}>
          {images.map((_, i) => (
            <View key={i} style={[styles.dot, i === imageIndex && styles.dotActive]} />
          ))}
        </View>
      )}

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <View style={styles.footer}>
        <View style={styles.interactions}>
          <TouchableOpacity style={styles.iconBtn} onPress={handleLikePress} activeOpacity={0.7}>
            <Animated.View style={{ transform: [{ scale: likeAnim }] }}>
              <Ionicons
                name={post.userLiked ? 'heart' : 'heart-outline'}
                size={28}
                color={post.userLiked ? colors.danger : colors.textStrong}
              />
            </Animated.View>
          </TouchableOpacity>
          {/* Reações com significado: separadas da curtida, abrem num toque */}
          <TouchableOpacity
            ref={reactBtnRef}
            style={styles.iconBtn}
            onPress={handleReactPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Reagir ao post"
          >
            <Animated.View style={[styles.reactIconWrap, { transform: [{ scale: reactAnim }] }]}>
              {myReaction ? (
                <Text style={styles.reactionEmoji}>{getReaction(myReaction)?.emoji}</Text>
              ) : (
                <Ionicons name="happy-outline" size={27} color={colors.textStrong} />
              )}
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleToggleCommentsAnimated} activeOpacity={0.7}>
            <Animated.View style={{ transform: [{ scale: commentsAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0.75],
            }) }] }}>
              <Ionicons
                name={showComments ? 'chatbubble' : 'chatbubble-outline'}
                size={26}
                color={showComments ? colors.primary : colors.textStrong}
              />
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleShare} activeOpacity={0.7}>
            <Ionicons name="paper-plane-outline" size={24} color={colors.textStrong} />
          </TouchableOpacity>
          {/* Salvar (privado): marcador à direita; ninguém é avisado e não há contador */}
          <TouchableOpacity
            style={[styles.iconBtn, styles.saveBtn]}
            onPress={handleSavePress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remover dos salvos' : 'Salvar post'}
          >
            <Animated.View style={{ transform: [{ scale: saveAnim }] }}>
              <Ionicons
                name={saved ? 'bookmark' : 'bookmark-outline'}
                size={25}
                color={saved ? colors.primary : colors.textStrong}
              />
            </Animated.View>
          </TouchableOpacity>
        </View>

        {/* Curtidas à esquerda, as 3 reações mais usadas ao lado. Tocar abre quem curtiu / quem reagiu;
            com "Ocultar contagens" os números somem e só ficam as pessoas */}
        <View style={styles.reactionSummary}>
          <TouchableOpacity
            onPress={() => setListMode('likes')}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6, left: 0, right: 8 }}
            accessibilityHint="Mostra quem curtiu"
          >
            <Text style={styles.likesCount}>
              {hideCounts
                ? 'Ver quem curtiu'
                : `${post.likes_count} ${post.likes_count === 1 ? 'curtida' : 'curtidas'}`}
            </Text>
          </TouchableOpacity>
          {topReactions(post).length > 0 && (
            <TouchableOpacity
              onPress={() => setListMode('reactions')}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
              style={styles.reactionIcons}
              accessibilityHint="Mostra quem reagiu"
            >
              {topReactions(post).map((k) => (
                <Text key={k} style={styles.summaryEmoji}>{getReaction(k)?.emoji}</Text>
              ))}
              {!hideCounts && <Text style={styles.reactionTotal}>{totalReactions(post)}</Text>}
            </TouchableOpacity>
          )}
        </View>

        {recipePost && (
          <RecipeBlock
            recipe={recipe}
            postId={post.id}
            onMadeIt={() => navigation.navigate('AddMeal', { recipeLink: { id: post.id, title: recipe?.title, author: author?.username ?? '' } })}
            onSeeMade={() => navigation.push('FilteredPosts', { recipeId: post.id, recipeTitle: recipe?.title })}
          />
        )}
        {!recipePost && !achievementPost && (
          <RecipeLinkLine
            link={recipeLink}
            removed={linkRemoved}
            onPress={() => recipeLink && navigation.push('PostDetail', { postId: recipeLink.id })}
          />
        )}
        <PlateSummary groups={foodGroups} />
        <DietBadges diets={diets} compact style={{ marginBottom: 6 }} />

        {/* Resumo nutricional da IA: só aparece para o DONO do post (e o banco também só
            deixa o dono ler a análise). Posts sem análise não mostram nada. */}
        {isOwnPost && !recipePost && !achievementPost && <MealNutritionSummary postId={post.id} analysis={post.meal_analyses} />}

        {caption ? (
          <Text style={styles.caption}>
            <Text style={styles.captionUser} onPress={() => onProfilePress?.(authorId)}>
              {author?.username ?? 'usuário'}{' '}
            </Text>
            <MentionText text={caption} onProfilePress={onProfilePress} />
          </Text>
        ) : null}

        {/* ── Comentários ──────────────────────────────────────────── */}
        {showComments && (
          <View style={styles.commentsSection}>
            {loadingComments
              ? <ActivityIndicator size="small" color={colors.textSubtitle} style={{ marginVertical: 8 }} />
              : threads.map(({ comment: c, replies }) => {
                  const expanded = !!expandedThreads[c.id];
                  return (
                    <View key={c.id}>
                      {renderComment(c, false)}
                      {replies.length > 0 && (
                        <TouchableOpacity
                          style={styles.threadToggle}
                          onPress={() => toggleThread(c.id)}
                          activeOpacity={0.7}
                        >
                          <View style={styles.threadLine} />
                          <Text style={styles.threadToggleText}>
                            {expanded
                              ? 'Ocultar respostas'
                              : (hideCounts ? 'Ver respostas' : `Ver ${replies.length} ${replies.length === 1 ? 'resposta' : 'respostas'}`)}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {expanded && replies.map(r => renderComment(r, true))}
                    </View>
                  );
                })
            }
            {replyTo && (
              <View style={styles.replyBar}>
                <Text style={styles.replyBarText} numberOfLines={1}>
                  Respondendo a <Text style={styles.replyBarUser}>@{replyTo.username}</Text>
                </Text>
                <TouchableOpacity
                  onPress={handleCancelReply}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={16} color={colors.textSubtitle} />
                </TouchableOpacity>
              </View>
            )}
            <MentionSuggestions
              items={commentMentionUsers}
              onSelect={(item) => setCommentText(prev => applySuggestion(prev, item))}
            />
            <View style={styles.commentInputRow}>
              <Image
                source={currentUserAvatar ? { uri: currentUserAvatar } : DEFAULT_AVATAR}
                style={styles.commentInputAvatar}
              />
              <TextInput
                ref={commentInputRef}
                style={styles.commentInput}
                placeholder={replyTo ? 'Escreva sua resposta...' : 'Adicione um comentário...'}
                placeholderTextColor={colors.textSubtitle}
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
                  ? <ActivityIndicator size="small" color={colors.primary} />
                  : <Ionicons
                      name="send"
                      size={20}
                      color={commentText.trim() ? colors.primary : colors.textSubtitle}
                    />
                }
              </TouchableOpacity>
            </View>
          </View>
        )}

        <TouchableOpacity onPress={handleToggleComments}>
          <Text style={styles.viewCommentsLink}>
            {hideCounts
              ? (showComments ? 'Ocultar comentários' : 'Ver comentários')
              : `${commentsCount} comentário${commentsCount === 1 ? '' : 's'}`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── Quem curtiu ───────────────────────────────────────────────── */}
      <ReactionPicker
        visible={!!pickerAnchor}
        anchor={pickerAnchor}
        current={myReaction}
        onPick={handlePickReaction}
        onClose={() => setPickerAnchor(null)}
      />

      <LikesListModal
        visible={!!listMode}
        mode={listMode ?? 'likes'}
        postId={post.id}
        onClose={() => setListMode(null)}
        onProfilePress={onProfilePress}
      />

      {/* ── Editar legenda ────────────────────────────────────────────── */}
      <EditCaptionModal
        visible={editVisible}
        initialCaption={caption}
        initialMealType={mealType}
        isRecipePost={recipePost}
        initialRecipe={recipe}
        initialFoodGroups={foodGroups}
        initialDiets={diets}
        initialLink={recipeLink}
        onClose={() => setEditVisible(false)}
        onSubmit={handleSubmitEdit}
        submitting={editSubmitting}
      />

      {/* ── Denunciar post ────────────────────────────────────────────── */}
      <ReportModal
        visible={reportVisible}
        onClose={() => setReportVisible(false)}
        onSubmit={handleSubmitReport}
        submitting={reportSubmitting}
      />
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

const makeStyles = (colors) => StyleSheet.create({
  card:                { backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.lightGray, marginBottom: 2 },
  cardZooming:         { overflow: 'visible' },
  header:              { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10 },
  userRow:             { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar:              { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.lightGray },
  username:            { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  timeAgo:             { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle },
  timeRow:             { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mealPill:            { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 7, borderRadius: 10, backgroundColor: colors.primary + '1A' },
  mealPillText:        { fontFamily: FONTS.medium, fontSize: 11, color: colors.primary },
  streakBadge:         { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  streakImg:           { position: 'absolute', width: 46, height: 46, resizeMode: 'contain' },
  streakNumber:        { fontFamily: FONTS.bold, fontSize: 15, color: colors.primary, marginTop: -5, marginLeft: 0 },
  streakNumberGray:    { color: '#AAAAAA' },
  streakImgInactive:   { opacity: 0.5 },
  imageWrapper:        { width: '100%' },
  imageWrapperZooming: { zIndex: 10 },
  postImage:           { width: '100%', height: 380, backgroundColor: colors.lightGray },
  dotsRow:             { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, paddingTop: 10 },
  dot:                 { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textSubtitle, opacity: 0.35 },
  dotActive:           { backgroundColor: colors.primary, opacity: 1 },
  heartOverlay:        { position: 'absolute', width: 260, height: 260, top: '50%', left: '50%', marginTop: -130, marginLeft: -130, zIndex: 10 },
  footer:              { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  interactions:        { flexDirection: 'row', gap: 6, marginBottom: 8, alignItems: 'center' },
  iconBtn:             { padding: 4 },
  saveBtn:             { marginLeft: 'auto' },
  likesCount:          { fontFamily: FONTS.bold, fontSize: 13, color: colors.textStrong },
  reactionSummary:     { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  reactionIcons:       { flexDirection: 'row', alignItems: 'center', gap: 3 },
  summaryEmoji:        { fontSize: 14 },
  reactionTotal:       { fontFamily: FONTS.bold, fontSize: 13, color: colors.textSubtitle, marginLeft: 2 },
  reactIconWrap:       { width: 26, height: 28, alignItems: 'center', justifyContent: 'center' },
  // largura/altura fixas e sem folga de fonte: o emoji fica alinhado com os outros ícones
  reactionEmoji:       { width: 26, height: 28, fontSize: 20, lineHeight: 28, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  caption:             { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 18, marginBottom: 4 },
  captionUser:         { fontFamily: FONTS.bold, color: colors.textStrong },
  viewCommentsLink:    { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: 2 },
  commentsSection:     { marginTop: 8 },
  commentRow:          { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  headerRight:         { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postMenuBackdrop:    { flex: 1 },
  postMenu:            { position: 'absolute', backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 8, minWidth: 160, overflow: 'hidden' },
  postMenuItem:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
  postMenuItemText:    { fontFamily: FONTS.medium, fontSize: 14, color: colors.danger },
  commentAvatar:       { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lightGray, flexShrink: 0 },
  commentBody:         { flex: 1, backgroundColor: colors.lightGray, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  commentUsername:     { fontFamily: FONTS.bold, fontSize: 12, color: colors.textStrong, marginBottom: 2 },
  commentText:         { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle },
  // ── Respostas ──────────────────────────────────────────────────────────────
  commentRowReply:     { marginLeft: 38 },
  commentAvatarReply:  { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.lightGray, flexShrink: 0 },
  commentHighlight:    { backgroundColor: colors.primary + '26' },
  replyLinkBtn:        { alignSelf: 'flex-start', marginTop: 3 },
  replyLink:           { fontFamily: FONTS.medium, fontSize: 11, color: colors.textSubtitle },
  threadToggle:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 38, marginBottom: 10 },
  threadLine:          { width: 22, height: 1, backgroundColor: colors.textSubtitle, opacity: 0.5 },
  threadToggleText:    { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },
  replyBar:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.lightGray },
  replyBarText:        { flex: 1, fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },
  replyBarUser:        { fontFamily: FONTS.bold, color: colors.textStrong },
  commentLikeBtn:      { alignItems: 'center', minWidth: 24, paddingLeft: 4 },
  commentLikeCount:    { fontFamily: FONTS.medium, fontSize: 11, color: colors.textSubtitle, marginTop: 1 },
  commentInputRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 8, borderTopWidth: 1, borderTopColor: colors.lightGray, paddingTop: 10, gap: 8 },
  commentInputAvatar:  { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lightGray, flexShrink: 0 },
  commentInput:        { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: colors.textStrong, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.lightGray, borderRadius: 16 },
});

// ── Estilos do modal de denúncia ────────────────────────────────────────────
const makeReportStyles = (colors) => StyleSheet.create({
  backdrop:      { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:         { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  handle:        { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  title:         { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong, marginBottom: 4 },
  subtitle:      { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginBottom: 14 },
  reasonRow:     { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  radio:         { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#CCCCCC', alignItems: 'center', justifyContent: 'center' },
  radioActive:   { borderColor: colors.primary },
  radioDot:      { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  reasonLabel:   { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
  descInput:     { marginTop: 8, minHeight: 64, maxHeight: 100, fontFamily: FONTS.regular, fontSize: 13, color: colors.textStrong, backgroundColor: colors.lightGray, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  actions:       { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn:     { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, backgroundColor: colors.lightGray },
  cancelText:    { fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
  submitBtn:     { flex: 1.4, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, backgroundColor: colors.danger },
  submitBtnDisabled: { backgroundColor: '#EFB4AD' },
  submitText:    { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
});

