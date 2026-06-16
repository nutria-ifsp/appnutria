// src/screens/AddMealScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, TextInput, ActivityIndicator,
  Alert, Image, Dimensions, Animated, Easing,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { processStreak } from '../hooks/useStreak';
import { supabase } from '../../supabase';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CAMERA_SIZE = SCREEN_WIDTH - 48; // margem de 24px em cada lado

// ── HeaderBar ─────────────────────────────────────────────────────────────────
function HeaderBar({ onBack, onPublish, publishing, canPublish }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="arrow-back" size={24} color={COLORS.textStrong} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Adicionar refeição</Text>
      <TouchableOpacity
        onPress={onPublish}
        disabled={!canPublish || publishing}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        {publishing
          ? <ActivityIndicator size="small" color={COLORS.primary} />
          : <Text style={[styles.publishBtn, !canPublish && styles.publishBtnDisabled]}>
              Publicar
            </Text>
        }
      </TouchableOpacity>
    </View>
  );
}

// ── StreakWidget ──────────────────────────────────────────────────────────────
// Widget animado de streak + meta calórica.
// A chama pulsa suavemente em loop, e o número de dias faz um fade-in ao montar.
function StreakWidget({ streak, calorieTarget }) {
  const flameScale  = useRef(new Animated.Value(1)).current;
  const fadeIn      = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Fade-in ao montar
    Animated.timing(fadeIn, {
      toValue: 1, duration: 500, useNativeDriver: true,
    }).start();

    // Pulso contínuo da chama
    Animated.loop(
      Animated.sequence([
        Animated.timing(flameScale, {
          toValue: 1.18, duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(flameScale, {
          toValue: 1, duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  if (!streak && !calorieTarget) return null;

  return (
    <Animated.View style={[styles.streakWidget, { opacity: fadeIn }]}>
      {streak > 0 && (
        <View style={styles.streakBlock}>
          <Animated.Text
            style={[styles.streakFlame, { transform: [{ scale: flameScale }] }]}
          >
            🔥
          </Animated.Text>
          <View>
            <Text style={styles.streakNumber}>{streak}</Text>
            <Text style={styles.streakLabel}>dias seguidos</Text>
          </View>
        </View>
      )}

      {streak > 0 && calorieTarget > 0 && (
        <View style={styles.streakDivider} />
      )}

      {calorieTarget > 0 && (
        <View style={styles.streakBlock}>
          <Ionicons name="flash" size={22} color={COLORS.primary} style={{ marginRight: 6 }} />
          <View>
            <Text style={styles.streakNumber}>{calorieTarget}</Text>
            <Text style={styles.streakLabel}>kcal / dia</Text>
          </View>
        </View>
      )}
    </Animated.View>
  );
}

// ── AddMealScreen ─────────────────────────────────────────────────────────────
export default function AddMealScreen({ navigation }) {
  const { session, profile, updateProfile } = useUser();
  const userId = session?.user?.id;
  const cameraRef    = useRef(null);
  const scrollRef    = useRef(null);
  const captionRef   = useRef(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [facing,       setFacing]       = useState('back');
  const [capturedUri,  setCapturedUri]  = useState(null);
  const [confirmedUri, setConfirmedUri] = useState(null);
  const [caption,      setCaption]      = useState('');
  const [publishing,   setPublishing]   = useState(false);

  useEffect(() => {
    if (permission && !permission.granted) requestPermission();
  }, []);

  // ── Capturar ──────────────────────────────────────────────────────────────
  const handleCapture = useCallback(async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.5 });
      setCapturedUri(photo.uri);
    } catch {
      Alert.alert('Erro', 'Não foi possível capturar a foto.');
    }
  }, []);

  // ── Galeria ───────────────────────────────────────────────────────────────
  const handleGallery = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Precisamos acessar sua galeria.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true, aspect: [1, 1], quality: 0.5,
    });
    if (!result.canceled) {
      setConfirmedUri(result.assets[0].uri);
      setCapturedUri(null);
    }
  }, []);

  const handleDiscard   = () => setCapturedUri(null);
  const handleConfirm   = () => { setConfirmedUri(capturedUri); setCapturedUri(null); };
  const handleSwapPhoto = () => { setConfirmedUri(null); setCapturedUri(null); };

  // ── Quando legenda recebe foco, scroll até ela ────────────────────────────
  const handleCaptionFocus = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 300);
  };

  // ── Publicar ──────────────────────────────────────────────────────────────
  const handlePublish = useCallback(async () => {
    if (!confirmedUri || publishing) return;
    setPublishing(true);
    try {
      const bytes = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = reader.result.split(',')[1];
            const binary = atob(base64);
            const arr = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
            resolve(arr);
          };
          reader.onerror = reject;
          reader.readAsDataURL(xhr.response);
        };
        xhr.onerror = reject;
        xhr.open('GET', confirmedUri);
        xhr.responseType = 'blob';
        xhr.send();
      });
      const filePath = `${userId}/${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('posts').upload(filePath, bytes, { contentType: 'image/jpeg', upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);

      const { error: insertErr } = await supabase
        .from('posts')
        .insert({ user_id: userId, image_url: urlData.publicUrl, caption: caption.trim() || null, likes_count: 0 });
      if (insertErr) throw insertErr;

      const { streak: newStreak, last_streak_update } = await processStreak(userId, profile);
      await updateProfile({ streak: newStreak, last_streak_update });

      navigation.navigate('TabsRoot', { refresh: Date.now() });
    } catch (err) {
      Alert.alert('Erro ao publicar', err.message ?? 'Tente novamente.');
    } finally {
      setPublishing(false);
    }
  }, [confirmedUri, caption, publishing, userId, profile, navigation, updateProfile]);

  // ── Área de câmera / foto ─────────────────────────────────────────────────
  const renderPhotoArea = () => {
    // Estado C: foto confirmada
    if (confirmedUri) {
      return (
        <View style={styles.photoContainer}>
          <Image source={{ uri: confirmedUri }} style={styles.photo} resizeMode="cover" />
          <TouchableOpacity style={styles.swapBtn} onPress={handleSwapPhoto}>
            <Ionicons name="close" size={18} color="#FFF" />
          </TouchableOpacity>
        </View>
      );
    }

    // Estado B: confirmação após câmera
    if (capturedUri) {
      return (
        <View style={styles.photoContainer}>
          <Image source={{ uri: capturedUri }} style={styles.photo} resizeMode="cover" />
          <View style={styles.confirmRow}>
            <TouchableOpacity style={[styles.confirmBtn, styles.confirmBtnDiscard]} onPress={handleDiscard}>
              <Ionicons name="close" size={28} color="#FFF" />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.confirmBtn, styles.confirmBtnAccept]} onPress={handleConfirm}>
              <Ionicons name="checkmark" size={28} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    // Estado A: sem permissão
    if (!permission?.granted) {
      return (
        <View style={styles.permissionBox}>
          <Ionicons name="camera-outline" size={48} color={COLORS.textSubtitle} />
          <Text style={styles.permissionText}>Permissão de câmera necessária</Text>
          <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission}>
            <Text style={styles.permissionBtnText}>Conceder permissão</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Estado A: câmera ao vivo
    return (
      <View style={styles.cameraContainer}>
        <TouchableOpacity style={styles.galleryOverlayBtn} onPress={handleGallery}>
          <Ionicons name="images-outline" size={16} color="#FFF" />
          <Text style={styles.galleryOverlayText}>Galeria</Text>
        </TouchableOpacity>

        <CameraView ref={cameraRef} style={styles.camera} facing={facing} />

        <TouchableOpacity
          style={styles.flipBtn}
          onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
        >
          <Ionicons name="camera-reverse-outline" size={20} color="#FFF" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HeaderBar
        onBack={() => navigation.goBack()}
        onPublish={handlePublish}
        publishing={publishing}
        canPublish={!!confirmedUri}
      />

      {/* KeyboardAvoidingView envolve tudo abaixo do header */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Widget de streak — só aparece se houver dados */}
          <StreakWidget
            streak={profile?.streak ?? 0}
            calorieTarget={profile?.calorie_target ?? 0}
          />

          {/* Área da câmera / foto — centralizada */}
          {renderPhotoArea()}

          {/* Botão de captura — só no estado A */}
          {!capturedUri && !confirmedUri && permission?.granted && (
            <View style={styles.captureRow}>
              <TouchableOpacity style={styles.captureBtn} onPress={handleCapture} activeOpacity={0.85}>
                <View style={styles.captureBtnInner} />
              </TouchableOpacity>
            </View>
          )}

          {/* Legenda — só após foto confirmada */}
          {confirmedUri && (
            <View style={styles.captionContainer}>
              <Text style={styles.captionLabel}>Legenda</Text>
              <TextInput
                ref={captionRef}
                style={styles.captionInput}
                placeholder="Conte como foi essa refeição..."
                placeholderTextColor={COLORS.textSubtitle}
                value={caption}
                onChangeText={setCaption}
                onFocus={handleCaptionFocus}
                multiline
                maxLength={300}
                textAlignVertical="top"
              />
              <Text style={styles.captionCount}>{caption.length}/300</Text>
            </View>
          )}

          {/* Espaço extra no fundo para o teclado não cobrir */}
          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea:      { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { paddingHorizontal: 24, paddingTop: SPACING.sm, paddingBottom: SPACING.lg },

  // Header
  header:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  headerTitle:        { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },
  publishBtn:         { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.primary },
  publishBtnDisabled: { fontFamily: FONTS.bold, fontSize: 15, color: '#CCC' },

  // ── Streak widget ─────────────────────────────────────────────────────────
  streakWidget: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF8F5',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFE0D0',
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginBottom: 16,
    gap: 0,
  },
  streakBlock:  { flexDirection: 'row', alignItems: 'center' },
  streakFlame:  { fontSize: 28, marginRight: 8 },
  streakNumber: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.textStrong, lineHeight: 24 },
  streakLabel:  { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textSubtitle },
  streakDivider:{ width: 1, height: 32, backgroundColor: '#FFD0B8', marginHorizontal: 20 },

  // ── Câmera ────────────────────────────────────────────────────────────────
  cameraContainer:   { width: CAMERA_SIZE, height: CAMERA_SIZE, borderRadius: 18, overflow: 'hidden', alignSelf: 'center', backgroundColor: '#000' },
  camera:            { flex: 1 },
  galleryOverlayBtn: { position: 'absolute', top: 10, right: 10, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  galleryOverlayText:{ fontFamily: FONTS.medium, fontSize: 12, color: '#FFF' },
  flipBtn:           { position: 'absolute', bottom: 10, right: 10, zIndex: 10, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 18, padding: 7 },

  // ── Botão de captura ──────────────────────────────────────────────────────
  captureRow:      { alignItems: 'center', marginTop: 20, marginBottom: 4 },
  captureBtn:      { width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  captureBtnInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: COLORS.primary },

  // ── Foto confirmada / aguardando ──────────────────────────────────────────
  photoContainer:     { width: CAMERA_SIZE, height: CAMERA_SIZE, borderRadius: 18, overflow: 'hidden', alignSelf: 'center', backgroundColor: COLORS.lightGray },
  photo:              { width: '100%', height: '100%' },
  swapBtn:            { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14, padding: 5 },
  confirmRow:         { position: 'absolute', bottom: 16, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 36 },
  confirmBtn:         { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  confirmBtnDiscard:  { backgroundColor: 'rgba(0,0,0,0.55)' },
  confirmBtnAccept:   { backgroundColor: COLORS.primary },

  // ── Permissão ─────────────────────────────────────────────────────────────
  permissionBox:     { width: CAMERA_SIZE, height: CAMERA_SIZE, borderRadius: 18, alignSelf: 'center', backgroundColor: COLORS.lightGray, alignItems: 'center', justifyContent: 'center', gap: 12 },
  permissionText:    { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center', paddingHorizontal: 24 },
  permissionBtn:     { backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: RADIUS.sm },
  permissionBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },

  // ── Legenda ───────────────────────────────────────────────────────────────
  captionContainer: { marginTop: 20 },
  captionLabel:     { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.textStrong, marginBottom: 8 },
  captionInput:     { borderWidth: 1, borderColor: COLORS.lightGray, borderRadius: RADIUS.sm, padding: 12, fontFamily: FONTS.regular, fontSize: 15, color: COLORS.textStrong, minHeight: 90 },
  captionCount:     { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSubtitle, textAlign: 'right', marginTop: 4 },
});
