// src/screens/tabs/FeedTab.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente auxiliar declarado dentro desta função.
//
// SOLUÇÃO DEFINITIVA para navegação de perfil no feed:
//
// O problema era que navigation era passado como PROP para dentro da FlatList.
// A FlatList reutiliza instâncias de componentes entre renders (reconciliação
// por key) — quando o FeedTab re-renderizava após voltar de uma tela, os
// FeedPostCards já renderizados mantinham as props do render anterior,
// incluindo o objeto navigation obsoleto.
//
// Solução: navigationRef — uma ref estável que SEMPRE aponta para o
// navigation atual. A ref é atualizada a cada render do FeedTab, mas
// sua identidade (o objeto ref em si) nunca muda. Os FeedPostCards
// leem navigation via ref.current no momento do clique, não no momento
// do render — então sempre têm acesso ao navigator correto.

import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, Modal, TextInput, Image,
  KeyboardAvoidingView, Platform, Alert, SafeAreaView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { useUser } from '../../context/UserContext';
import { useFeed } from '../../hooks/useFeed';
import { processStreak } from '../../hooks/useStreak';
import PostCard from '../../components/PostCard';
import { supabase } from '../../../supabase';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme';

const DEFAULT_AVATAR = 'https://i.imgur.com/lOsEl90.png';

// ── Componentes auxiliares — FORA do FeedTab (regra permanente) ───────────────

function ListFooter({ loadingMore }) {
  if (!loadingMore) return <View style={{ height: 80 }} />;
  return (
    <View style={styles.footerLoader}>
      <ActivityIndicator size="small" color={COLORS.primary} />
    </View>
  );
}

function EmptyFeed() {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>🍽️</Text>
      <Text style={styles.emptyTitle}>Nenhuma refeição ainda</Text>
      <Text style={styles.emptySubtitle}>
        Seja o primeiro a compartilhar uma refeição saudável!
      </Text>
    </View>
  );
}

// ── FeedPostCard ──────────────────────────────────────────────────────────────
// Wrapper que repassa onProfilePress para o PostCard.
// A função vem do FeedTab onde navigation.push está disponível de forma estável.
function FeedPostCard({
  post, index, flatListRef,
  currentUserId, currentUserAvatar,
  onLike, onAddComment, onFetchComments,
  onSubscribeToComments, onUnsubscribeFromComments,
  onProfilePress,
}) {
  return (
    <PostCard
      post={post}
      currentUserId={currentUserId}
      currentUserAvatar={currentUserAvatar}
      onLike={onLike}
      onAddComment={onAddComment}
      onFetchComments={onFetchComments}
      onSubscribeToComments={onSubscribeToComments}
      onUnsubscribeFromComments={onUnsubscribeFromComments}
      flatListRef={flatListRef}
      postIndex={index}
      onProfilePress={onProfilePress}
    />
  );
}

// ── FeedTab ───────────────────────────────────────────────────────────────────
export default function FeedTab({ navigation, openAddModal, onAddModalClose }) {
  const { session, profile, updateProfile } = useUser();
  const userId        = session?.user?.id;
  const flatListRef   = useRef(null);
  const navigationRef = useRef(navigation);
  // Atualiza a ref a cada render — garante que handleProfilePress
  // sempre leia o navigation atual, mesmo após voltar de outra tela.
  navigationRef.current = navigation;
  const route       = useRoute();

  const {
    posts, loading, loadingMore, hasMore,
    fetchPosts, fetchMore, toggleLike,
    fetchComments, addComment, prependPost,
    subscribeToComments, unsubscribeFromComments,
  } = useFeed(userId);

  const [modalVisible, setModalVisible] = useState(false);
  const [pickedImage,  setPickedImage]  = useState(null);

  // Abre modal quando o botão + do bottom nav é pressionado
  useEffect(() => {
    if (openAddModal) setModalVisible(true);
  }, [openAddModal]);
  const [caption,      setCaption]      = useState('');
  const [publishing,   setPublishing]   = useState(false);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  // Scroll até post específico quando vindo do perfil público
  useEffect(() => {
    const scrollToPostId = route.params?.scrollToPostId;
    if (!scrollToPostId || posts.length === 0) return;
    const index = posts.findIndex(p => p.id === scrollToPostId);
    if (index >= 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
      }, 150);
    }
  }, [posts, route.params?.scrollToPostId]);

  // ── Câmera / Galeria ──────────────────────────────────────────────────────
  const handleCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos acessar a câmera.'); return; }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.7 });
    if (!result.canceled) setPickedImage(result.assets[0].uri);
  };

  const handleGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos acessar sua galeria.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.7 });
    if (!result.canceled) setPickedImage(result.assets[0].uri);
  };

  // ── Publicar post ─────────────────────────────────────────────────────────
  const handlePublish = async () => {
    if (!pickedImage || publishing) return;
    setPublishing(true);
    try {
      const response = await fetch(pickedImage);
      const blob     = await response.blob();
      const arrayBuf = await new Response(blob).arrayBuffer();
      const filePath = `${userId}/${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('posts').upload(filePath, arrayBuf, { contentType: 'image/jpeg', upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);

      const { data: newPost, error: insertErr } = await supabase
        .from('posts')
        .insert({ user_id: userId, image_url: urlData.publicUrl, caption: caption.trim() || null, likes_count: 0 })
        .select(`id, image_url, caption, likes_count, created_at, profiles ( id, username, avatar_url, streak )`)
        .single();
      if (insertErr) throw insertErr;

      const newStreak = await processStreak(userId, profile?.streak ?? 0);
      await updateProfile({ streak: newStreak });

      prependPost(newPost);
      setPickedImage(null);
      setCaption('');
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Erro ao publicar', err.message ?? 'Tente novamente.');
    } finally {
      setPublishing(false);
    }
  };

  const handleCloseModal = () => {
    setPickedImage(null);
    setCaption('');
    setModalVisible(false);
    onAddModalClose?.();
  };

  // ── handleProfilePress — Inversão de Controle ────────────────────────────
  // Criada no FeedTab onde navigation é estável (prop de TabsRoot registrado no Stack).
  // Usa navigation.push para forçar nova instância no stack em vez de reutilizar
  // uma tela em cache — evita o problema de estado obsoleto ao voltar e navegar de novo.
const handleProfilePress = (postUserId) => {
    if (!postUserId) return;
    
    // Fim da divisão! Todo mundo vai para o Stack, igual ao Instagram.
    // O .push garante que uma NOVA tela seja empilhada, resolvendo o bug do cache de uma vez por todas.
    navigation.push('PublicProfile', { userId: postUserId });
  };

  const renderItem = ({ item, index }) => (
    <FeedPostCard
      post={item}
      index={index}
      flatListRef={flatListRef}
      currentUserId={userId}
      currentUserAvatar={profile?.avatar_url}
      onLike={toggleLike}
      onAddComment={addComment}
      onFetchComments={fetchComments}
      onSubscribeToComments={subscribeToComments}
      onUnsubscribeFromComments={unsubscribeFromComments}
      onProfilePress={handleProfilePress}
    />
  );

  const keyExtractor = (item) => String(item.id);

  return (
    <View style={styles.container}>

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <Image source={{ uri: 'https://i.imgur.com/pPL5jeX.png' }} style={styles.headerLogo} resizeMode="contain" />
        <View style={styles.headerIcons}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Search')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="search-outline" size={26} color={COLORS.textSubtitle} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Feed ────────────────────────────────────────────────────────── */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        {loading ? (
          <View style={styles.centerLoader}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={posts}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            onEndReached={fetchMore}
            onEndReachedThreshold={0.4}
            onRefresh={fetchPosts}
            refreshing={loading}
            ListEmptyComponent={EmptyFeed}
            ListFooterComponent={<ListFooter loadingMore={loadingMore} />}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={posts.length === 0 && styles.emptyList}
          />
        )}
      </KeyboardAvoidingView>

      {/* ── Modal ───────────────────────────────────────────────────────── */}
      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleCloseModal}>
        <SafeAreaView style={styles.modalSafe}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={handleCloseModal}>
                <Ionicons name="close" size={26} color={COLORS.textStrong} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Nova Refeição</Text>
              <TouchableOpacity onPress={handlePublish} disabled={!pickedImage || publishing}>
                {publishing
                  ? <ActivityIndicator size="small" color={COLORS.primary} />
                  : <Text style={[styles.publishBtn, !pickedImage && styles.publishBtnDisabled]}>Publicar</Text>
                }
              </TouchableOpacity>
            </View>

            {pickedImage ? (
              <View style={styles.previewContainer}>
                <Image source={{ uri: pickedImage }} style={styles.previewImage} resizeMode="cover" />
                <TouchableOpacity style={styles.changePhotoBtn} onPress={() => setPickedImage(null)}>
                  <Ionicons name="refresh-outline" size={16} color={COLORS.background} />
                  <Text style={styles.changePhotoText}>Trocar foto</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.photoPickerContainer}>
                <TouchableOpacity style={[styles.photoBtn, styles.photoBtnPrimary]} onPress={handleCamera} activeOpacity={0.8}>
                  <Ionicons name="camera-outline" size={28} color={COLORS.background} />
                  <Text style={styles.photoBtnTextLight}>Tirar Foto</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.photoBtn, styles.photoBtnSecondary]} onPress={handleGallery} activeOpacity={0.8}>
                  <Ionicons name="images-outline" size={28} color={COLORS.textStrong} />
                  <Text style={styles.photoBtnTextDark}>Escolher da Galeria</Text>
                </TouchableOpacity>
              </View>
            )}

            {pickedImage && (
              <View style={styles.captionContainer}>
                <Image source={{ uri: profile?.avatar_url ?? DEFAULT_AVATAR }} style={styles.captionAvatar} />
                <TextInput
                  style={styles.captionInput}
                  placeholder="Adicione uma legenda..."
                  placeholderTextColor={COLORS.textSubtitle}
                  value={caption}
                  onChangeText={setCaption}
                  multiline
                  maxLength={300}
                />
              </View>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container:            { flex: 1, backgroundColor: COLORS.background },
  header:               { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray, backgroundColor: COLORS.background },
  headerLogo:           { height: 32, width: 120 },
  headerIcons:          { flexDirection: 'row', alignItems: 'center', gap: 16 },
  centerLoader:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyList:            { flexGrow: 1 },
  footerLoader:         { paddingVertical: 20, alignItems: 'center' },
  emptyContainer:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  emptyEmoji:           { fontSize: 56, marginBottom: SPACING.md },
  emptyTitle:           { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textStrong, marginBottom: SPACING.xs, textAlign: 'center' },
  emptySubtitle:        { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center', lineHeight: 20 },
  modalSafe:            { flex: 1, backgroundColor: COLORS.background },
  modalHeader:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  modalTitle:           { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },
  publishBtn:           { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.primary },
  publishBtnDisabled:   { color: COLORS.textSubtitle },
  photoPickerContainer: { flex: 1, justifyContent: 'center', paddingHorizontal: SPACING.lg, gap: 16 },
  photoBtn:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18, borderRadius: RADIUS.md, gap: 12 },
  photoBtnPrimary:      { backgroundColor: COLORS.primary },
  photoBtnSecondary:    { backgroundColor: COLORS.lightGray },
  photoBtnTextLight:    { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.background },
  photoBtnTextDark:     { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },
  previewContainer:     { position: 'relative' },
  previewImage:         { width: '100%', height: 320 },
  changePhotoBtn:       { position: 'absolute', bottom: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  changePhotoText:      { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.background },
  captionContainer:     { flexDirection: 'row', alignItems: 'flex-start', padding: 16, borderTopWidth: 1, borderTopColor: COLORS.lightGray, gap: 12 },
  captionAvatar:        { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.lightGray },
  captionInput:         { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: COLORS.textStrong, minHeight: 60, textAlignVertical: 'top' },
});
