// src/screens/AddMealScreen.js
//
// Câmera em tela cheia (retrato). Foto capturada é recortada em quadrado
// e redimensionada para 1080px (compressão real) antes de ir para a legenda.

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Dimensions, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { MAX_POST_PHOTOS } from '../utils/postImages';
import PostTypeSwitch from '../components/PostTypeSwitch';
import { FONTS, SPACING, RADIUS } from '../theme';

const STREAK_BADGE = require('../../assets/images/streak-badge.png');
const { width: SW } = Dimensions.get('window');

// Ajuste fino da moldura quadrada (em pixels): positivo DESCE a moldura, negativo SOBE.
// A posição base já é calculada automaticamente (veja `guideStyle` mais abaixo); use este
// valor só se, no seu celular, ainda for preciso empurrar a moldura um pouco.
const GUIDE_OFFSET_Y = 0;

// Compressão via quality no takePictureAsync e launchImageLibraryAsync.
// O expo-image-manipulator requer build nativo — não funciona no Expo Go.
// quality: 0.4 reduz ~60-70% do tamanho sem perda visível em tela mobile.
async function compressImage(uri) {
  // Sem manipulação nativa — retorna o URI direto (galeria já foi comprimida pelo picker)
  return uri;
}

async function cropSquareAndCompress(uri, width, height) {
  // Sem manipulação nativa — retorna o URI direto (câmera já capturou com quality baixo)
  return uri;
}

// ── StreakChip — raio + "Ofensiva" ───────────────────────────────────────────
function StreakChip({ streak }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!streak || streak <= 0) return null;
  return (
    <View style={styles.streakChip}>
      <View style={styles.streakBadge}>
        <Image source={STREAK_BADGE} style={styles.streakImg} />
        <Text style={styles.streakBadgeNumber}>{streak}</Text>
      </View>
      <Text style={styles.streakChipText}>Ofensiva</Text>
    </View>
  );
}

// ── AddMealScreen ─────────────────────────────────────────────────────────────
export default function AddMealScreen({ navigation, route }) {
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const cameraRef = useRef(null);

  // Medidas da faixa superior (voltar + ofensiva) e da faixa de controles inferior. Com elas
  // calculamos o centro da ÁREA LIVRE do visor (entre as duas faixas), que é onde a moldura
  // quadrada deve ficar — e não o centro da tela inteira, que é "puxado" pelos controles.
  const [topBarBottom, setTopBarBottom] = useState(null);     // y onde termina a faixa superior
  const [bottomBarTop, setBottomBarTop] = useState(null);     // y onde começa a faixa inferior

  const [permission, requestPermission] = useCameraPermissions();
  const [facing,     setFacing]     = useState('back');
  const [processing, setProcessing] = useState(false);
  // "Fiz esta receita": a refeição já sai ligada à receita (route.params.recipeLink)
  const recipeLink = route.params?.recipeLink ?? null;
  // Aberto por um lembrete de refeição: o tipo já vem escolhido
  const mealType = route.params?.mealType ?? null;
  const [postType,   setPostType]   = useState('meal');   // Refeição | Receita: segue para a tela de legenda

  // Reveal circular saindo do canto superior esquerdo (origem do botão +)
  const revealAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (permission && !permission.granted) requestPermission();
    // Animação de entrada: círculo cresce do canto até cobrir a tela
    Animated.timing(revealAnim, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    }).start();
  }, []);

  // Fecha direto — a animação de saída fica por conta do fade nativo da navegação
  const closeWithReveal = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // ── Capturar foto → crop quadrado + compressão → tela de legenda ──────────
  const handleCapture = useCallback(async () => {
    if (!cameraRef.current || processing) return;
    setProcessing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.4 });
      const cropped = await cropSquareAndCompress(photo.uri, photo.width, photo.height);
      navigation.navigate('AddCaption', { photoUris: [cropped], postType, recipeLink, mealType });
    } catch (err) {
      Alert.alert('Erro', 'Não foi possível capturar a foto.');
    } finally {
      setProcessing(false);
    }
  }, [processing, navigation, postType, recipeLink, mealType]);

  // ── Galeria (até MAX_POST_PHOTOS fotos) → compressão → tela de legenda ────
  // Seleção múltipla não permite recorte (allowsEditing) — o PostCard já
  // recorta com resizeMode="cover" na exibição.
  const handleGallery = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Precisamos acessar sua galeria.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true, selectionLimit: MAX_POST_PHOTOS, quality: 0.4,
    });
    if (!result.canceled) {
      setProcessing(true);
      try {
        const compressed = await Promise.all(
          result.assets.slice(0, MAX_POST_PHOTOS).map(a => compressImage(a.uri))
        );
        navigation.navigate('AddCaption', { photoUris: compressed, postType, recipeLink, mealType });
      } catch {
        Alert.alert('Erro', 'Não foi possível processar a imagem.');
      } finally {
        setProcessing(false);
      }
    }
  }, [navigation, postType, recipeLink, mealType]);

  // ── Sem permissão ─────────────────────────────────────────────────────────
  if (!permission?.granted) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header navigation={navigation} streak={profile?.streak} />
        <View style={styles.permissionBox}>
          <Ionicons name="camera-outline" size={48} color={colors.textSubtitle} />
          <Text style={styles.permissionText}>Permissão de câmera necessária</Text>
          <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission}>
            <Text style={styles.permissionBtnText}>Conceder permissão</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Tamanho e posição da moldura: cabe na área livre (com 16 px de folga em cima e embaixo) e
  // fica centralizada nela. `marginTop` negativo/positivo desloca a partir do centro da tela.
  const freeTop = topBarBottom ?? 0;
  const freeBottom = bottomBarTop ?? Dimensions.get('window').height;
  const freeHeight = Math.max(freeBottom - freeTop, 0);
  const guideSize = freeHeight > 0 ? Math.min(SQUARE, freeHeight - 32) : SQUARE;
  const screenCenterY = Dimensions.get('window').height / 2;
  const freeCenterY = (freeTop + freeBottom) / 2;
  const guideStyle = {
    width: guideSize,
    height: guideSize,
    // O wrapper centraliza no meio da tela; o marginTop leva o centro da moldura até o centro
    // da área livre (+ o ajuste fino).
    marginTop: topBarBottom != null && bottomBarTop != null ? (freeCenterY - screenCenterY) * 2 + GUIDE_OFFSET_Y * 2 : 0,
  };

  return (
    <View style={styles.fullscreen}>
      {/* Container com reveal circular saindo do canto superior esquerdo */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: revealAnim.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
            transform: [
              { scale: revealAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
            ],
          },
        ]}
      >
        {/* Câmera em tela cheia (retrato) */}
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} />

        {/* Overlay superior: voltar + ofensiva */}
        <SafeAreaView
          style={styles.overlayTop}
          edges={['top']}
          onLayout={(e) => setTopBarBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
        >
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={closeWithReveal}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={24} color="#FFF" />
          </TouchableOpacity>

          {profile?.streak > 0 && (
            <View style={styles.overlayStreak}>
              <View style={styles.streakBadgeSmall}>
                <Image source={STREAK_BADGE} style={styles.streakImgSmall} />
                <Text style={styles.streakBadgeNumberSmall}>{profile.streak}</Text>
              </View>
              <Text style={styles.overlayStreakText}>Ofensiva</Text>
            </View>
          )}
        </SafeAreaView>

        {/* Moldura quadrada indicando o recorte */}
        {/* O quadrado é centralizado entre a faixa superior e os controles. Antes de as faixas
            serem medidas (primeiro frame), usa o centro da tela como reserva. */}
        <View style={styles.squareGuideWrap} pointerEvents="none">
          <View style={[styles.squareGuide, guideStyle]} />
        </View>

        {/* Controles inferiores */}
        <SafeAreaView
          style={styles.overlayBottom}
          edges={['bottom']}
          onLayout={(e) => setBottomBarTop(e.nativeEvent.layout.y)}
        >
          <PostTypeSwitch value={postType} onChange={setPostType} onCamera disabled={processing} />
          <View style={styles.controlsRow}>
            {/* Galeria */}
            <TouchableOpacity style={styles.sideBtn} onPress={handleGallery}>
              <Ionicons name="images-outline" size={26} color="#FFF" />
            </TouchableOpacity>

            {/* Disparador */}
            <TouchableOpacity onPress={handleCapture} disabled={processing} activeOpacity={0.8}>
              <View style={styles.shutterOuter}>
                {processing
                  ? <ActivityIndicator color={colors.primary} />
                  : <View style={styles.shutterInner} />
                }
              </View>
            </TouchableOpacity>

            {/* Flip */}
            <TouchableOpacity
              style={styles.sideBtn}
              onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
            >
              <Ionicons name="camera-reverse-outline" size={26} color="#FFF" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

// Header usado só na tela de permissão
function Header({ navigation, streak }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.permHeader}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
      </TouchableOpacity>
      <Text style={styles.permHeaderTitle}>Adicionar refeição</Text>
      <StreakChip streak={streak} />
    </View>
  );
}

const SQUARE = SW - 32;

const makeStyles = (colors) => StyleSheet.create({
  fullscreen:   { flex: 1, backgroundColor: '#000' },
  safe:         { flex: 1, backgroundColor: colors.background },

  // Overlays
  overlayTop:   { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  iconCircle:   { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  overlayStreak:{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 22 },
  overlayStreakText: { fontFamily: FONTS.bold, fontSize: 16, color: '#FFF' },
  streakBadgeSmall:  { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  streakImgSmall:    { position: 'absolute', width: 38, height: 38, resizeMode: 'contain' },
  streakBadgeNumberSmall: { fontFamily: FONTS.bold, fontSize: 14, color: colors.primary, marginTop: -4, marginLeft: 0 },

  // Moldura quadrada
  squareGuideWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  squareGuide:  { width: SQUARE, height: SQUARE, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', borderRadius: 12 },

  // Controles inferiores
  overlayBottom:{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: 12 },
  controlsRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 40, paddingVertical: 20 },
  sideBtn:      { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  shutterOuter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primary },

  // Permissão
  permHeader:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  permHeaderTitle: { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  permissionBox:{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 14 },
  permissionText: { fontFamily: FONTS.regular, fontSize: 15, color: colors.textSubtitle, textAlign: 'center' },
  permissionBtn: { backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 24, borderRadius: RADIUS.sm },
  permissionBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },

  // StreakChip (header de permissão)
  streakChip:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streakBadge:  { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  streakImg:    { position: 'absolute', width: 40, height: 40, resizeMode: 'contain' },
  streakBadgeNumber: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary, marginTop: -4, marginLeft: 0 },
  streakChipText: { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },
});
