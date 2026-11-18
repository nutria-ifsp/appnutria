// src/screens/AddCaptionScreen.js
//
// Tela de legenda — aparece após escolher a(s) foto(s) na AddMealScreen.
// Recebe `photoUris` (até MAX_POST_PHOTOS), permite adicionar/remover fotos
// e publica o post.
//
// NOVO (IA): para posts de refeição, quem tem acesso aos recursos de IA vê o painel
// "Análise nutricional com IA". Ao publicar, a análise (já revisada/editada pela
// pessoa) é gravada na tabela meal_analyses, ligada ao post recém-criado. Se algo
// falhar na análise, o post é publicado normalmente — a IA nunca bloqueia a publicação.

import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, Image, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { startOfWeek, normalizeGroups } from '../utils/foodGroups';
import { normalizeDiets } from '../utils/diets';
import { usePremiumColors } from '../theme/premium';
import { buildGoalProgress, DEFAULT_GOAL } from '../utils/weeklyGoals';
import { MAX_POST_PHOTOS } from '../utils/postImages';
import { applySuggestion } from '../utils/mentions';
import { suggestMealType, getMealType } from '../utils/mealTypes';
import MentionSuggestions, { useMentionSuggestions } from '../components/MentionSuggestions';
import MealTypeChips from '../components/MealTypeChips';
import FoodGroupChips from '../components/FoodGroupChips';
import DietChips from '../components/DietChips';
import CollapsibleSection, { markedLabel } from '../components/CollapsibleSection';
import PostTypeSwitch from '../components/PostTypeSwitch';
import RecipeLinkField from '../components/RecipeLinkField';
import RecipeFields from '../components/RecipeFields';
import { emptyRecipeDraft, validateRecipeDraft, recipePayload } from '../utils/postTypes';
import { uriToBytes } from '../utils/uploads';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { hasPremiumAccess } from '../utils/premium';
import { saveMealAnalysis } from '../utils/mealAnalysis';
import MealAnalysisPanel from '../components/MealAnalysisPanel';
import { rescheduleMealReminders } from '../utils/mealReminders';
import { FONTS, SPACING } from '../theme';

const STREAK_BADGE = require('../../assets/images/streak-badge.png');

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

export default function AddCaptionScreen({ route, navigation }) {
  const { photoUris: initialUris, photoUri, postType: initialPostType, recipeLink: initialRecipeLink, mealType: initialMealType } = route.params;
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [photos,     setPhotos]     = useState(() => initialUris ?? (photoUri ? [photoUri] : []));
  const [caption,    setCaption]    = useState('');
  const [publishing, setPublishing] = useState(false);
  const [progress,   setProgress]   = useState('');
  // Tipo de refeição: opcional, já vem sugerido pelo horário (tocar de novo limpa)
  const [mealType, setMealType] = useState(() => initialMealType ?? suggestMealType());
  // Grupos alimentares do prato: opcional, vários podem ser marcados
  const [foodGroups, setFoodGroups] = useState([]);
  const [diets, setDiets] = useState([]);   // dietas que a refeição atende (declarado pela pessoa)
  // Tipo do post: refeição (padrão) ou receita (título, ingredientes e modo de preparo)
  const [postType, setPostType] = useState(initialPostType === 'recipe' ? 'recipe' : 'meal');
  const [recipeDraft, setRecipeDraft] = useState(emptyRecipeDraft);
  const isRecipePost = postType === 'recipe';
  // Refeição feita com uma receita (opcional): { id, title, author }
  const [recipeLink, setRecipeLink] = useState(initialRecipeLink ?? null);
  const suggestions = useMentionSuggestions(caption);

  // ── IA: análise nutricional ────────────────────────────────────────────────
  // O "Modo sem números" esconde calorias/macros, então a análise some junto
  // (o objetivo dela é justamente mostrar números).
  const noNumbers = useNoNumbers();
  const P = usePremiumColors();   // paleta roxa dos recursos Premium
  const showAnalysis = hasPremiumAccess(profile) && !noNumbers && !isRecipePost;
  // O painel avisa aqui o que está na tela: itens, total e se há itens editados
  // que ainda não foram recalculados (pending).
  const [analysis, setAnalysis] = useState({ hasAnalysis: false, items: [], total: null, pending: false });

  // Depois da análise, a IA sugere os grupos alimentares do prato e as dietas que a refeição
  // atende. Marcamos esses chips automaticamente, SOMANDO ao que a pessoa já tinha marcado (não
  // apagamos nada que ela escolheu). Ela pode desmarcar ou marcar mais o que quiser.
  const handleTags = useCallback(({ foodGroups: groups, diets: suggestedDiets }) => {
    setFoodGroups((prev) => normalizeGroups([...prev, ...groups]));
    setDiets((prev) => normalizeDiets([...prev, ...suggestedDiets]));
  }, []);

  const addPhotos = useCallback((uris) => {
    setPhotos(prev => [...prev, ...uris.filter(u => !prev.includes(u))].slice(0, MAX_POST_PHOTOS));
  }, []);

  const removePhoto = useCallback((index) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
  }, []);

  const pickFromCamera = useCallback(async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos da câmera.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.4 });
    if (!result.canceled) addPhotos([result.assets[0].uri]);
  }, [addPhotos]);

  const pickFromGallery = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos acessar sua galeria.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      selectionLimit: MAX_POST_PHOTOS - photos.length,
      quality: 0.4,
    });
    if (!result.canceled) addPhotos(result.assets.map(a => a.uri));
  }, [addPhotos, photos.length]);

  const handleAddPhoto = useCallback(() => {
    Alert.alert('Adicionar foto', 'Como você quer adicionar?', [
      { text: 'Câmera', onPress: pickFromCamera },
      { text: 'Galeria', onPress: pickFromGallery },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }, [pickFromCamera, pickFromGallery]);

  // Publica o post. `saveAnalysis` diz se a análise de IA deve ser gravada junto.
  const doPublish = useCallback(async (saveAnalysis) => {
    if (publishing || photos.length === 0) return;
    if (isRecipePost) {
      const problem = validateRecipeDraft(recipeDraft);
      if (problem) { Alert.alert('Receita incompleta', problem); return; }
    }
    setPublishing(true);
    const uploadedPaths = [];
    try {
      const urls = [];
      for (let i = 0; i < photos.length; i++) {
        setProgress(photos.length > 1 ? `${i + 1}/${photos.length}` : '');
        const bytes = await uriToBytes(photos[i]);
        const filePath = `${userId}/${Date.now()}-${i}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('posts').upload(filePath, bytes, { contentType: 'image/jpeg', upsert: false });
        if (uploadErr) throw uploadErr;
        uploadedPaths.push(filePath);
        urls.push(supabase.storage.from('posts').getPublicUrl(filePath).data.publicUrl);
      }

      // Posts da semana, para mostrar o progresso da meta depois (nunca bloqueia a publicação)
      let weekPosts = [];
      if (!isRecipePost) {
        try {
          const { data } = await supabase.from('posts').select('created_at, food_groups, meal_type, post_type')
            .eq('user_id', userId).gte('created_at', startOfWeek().toISOString());
          weekPosts = data ?? [];
        } catch { /* sem o modal, só isso */ }
      }

      // image_url = capa (grids, denúncias); image_urls só em posts com 2+ fotos,
      // assim posts de uma foto seguem funcionando mesmo sem a migration 0003.
      // O banco atualiza o streak automaticamente via trigger no INSERT.
      const { data: newPost, error: insertErr } = await supabase.from('posts').insert({
        user_id: userId,
        image_url: urls[0],
        ...(urls.length > 1 ? { image_urls: urls } : {}),
        caption: caption.trim() || null,
        post_type: postType,
        // refeição: tipo e grupos (vazio vira nulo); receita: os dados da receita
        ...(isRecipePost
          ? { recipe: recipePayload(recipeDraft), meal_type: null, food_groups: null }
          : { meal_type: mealType, food_groups: foodGroups.length ? foodGroups : null }),
        diets: diets.length ? diets : null,
        ...(!isRecipePost && recipeLink?.id ? { recipe_post_id: recipeLink.id } : {}),
      }).select('id').single();   // .select('id').single() devolve o id do post recém-criado
      if (insertErr) throw insertErr;

      // Análise nutricional por IA (opcional): grava ligada ao post recém-criado.
      // Se falhar, o post continua publicado — a análise é um extra e nunca bloqueia.
      if (saveAnalysis && showAnalysis && analysis.hasAnalysis && newPost?.id) {
        try {
          await saveMealAnalysis({ postId: newPost.id, userId, items: analysis.items });
        } catch (e) {
          console.warn('saveMealAnalysis:', e?.message);
        }
      }
      rescheduleMealReminders(userId);   // a refeição de hoje já foi registrada

      // Receitas não entram na meta semanal
      const goalProgress = isRecipePost ? null : buildGoalProgress(profile?.weekly_goal ?? DEFAULT_GOAL, weekPosts, { food_groups: foodGroups, meal_type: mealType });
      navigation.navigate('TabsRoot', { refresh: Date.now(), ...(goalProgress ? { goalProgress } : {}) });
    } catch (err) {
      // Não deixa fotos órfãs no Storage se o post não chegou a ser criado
      if (uploadedPaths.length > 0) {
        supabase.storage.from('posts').remove(uploadedPaths).catch(() => {});
      }
      Alert.alert('Erro ao publicar', err.message ?? 'Tente novamente.');
    } finally {
      setPublishing(false);
      setProgress('');
    }
  }, [photos, caption, mealType, foodGroups, diets, postType, recipeDraft, recipeLink, isRecipePost, publishing, userId, navigation, profile?.weekly_goal, analysis, showAnalysis]);

  // Botão "Publicar": se a pessoa editou itens da análise e não recalculou, pergunta o que fazer.
  const handlePublish = useCallback(() => {
    if (showAnalysis && analysis.hasAnalysis && analysis.pending) {
      Alert.alert(
        'Itens editados sem recalcular',
        'Você editou itens da análise e ainda não recalculou os valores. Quer voltar e recalcular, ou publicar sem a análise nutricional?',
        [
          { text: 'Voltar e recalcular', style: 'cancel' },
          { text: 'Publicar sem a análise', onPress: () => doPublish(false) },
        ],
      );
      return;
    }
    doPublish(true);
  }, [showAnalysis, analysis, doPublish]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Nova publicação</Text>
        <TouchableOpacity onPress={handlePublish} disabled={publishing || photos.length === 0}>
          {publishing
            ? (
              <View style={styles.publishingRow}>
                {progress ? <Text style={styles.progressText}>{progress}</Text> : null}
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            )
            : <Text style={styles.publishText}>Publicar</Text>
          }
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <PostTypeSwitch value={postType} onChange={setPostType} disabled={publishing} />

          {/* Fotos do post — a primeira é a capa */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.thumbsRow}
          >
            {photos.map((uri, i) => (
              <View key={uri} style={styles.thumbWrap}>
                <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
                {photos.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => removePhoto(i)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    disabled={publishing}
                  >
                    <Ionicons name="close" size={14} color="#FFF" />
                  </TouchableOpacity>
                )}
              </View>
            ))}
            {photos.length < MAX_POST_PHOTOS && (
              <TouchableOpacity
                style={styles.addTile}
                onPress={handleAddPhoto}
                activeOpacity={0.7}
                disabled={publishing}
              >
                <Ionicons name="add" size={28} color={colors.textSubtitle} />
              </TouchableOpacity>
            )}
          </ScrollView>
          <Text style={styles.photoCount}>{photos.length}/{MAX_POST_PHOTOS} fotos</Text>

          {isRecipePost ? (
            <RecipeFields value={recipeDraft} onChange={setRecipeDraft} disabled={publishing} style={{ marginBottom: 4 }} />
          ) : (
            <>
              <CollapsibleSection title="Tipo de refeição" summary={getMealType(mealType)?.label} style={{ marginTop: SPACING.md }}>
                <MealTypeChips value={mealType} onChange={setMealType} disabled={publishing} />
              </CollapsibleSection>

              <CollapsibleSection title="O que tem no seu prato? (opcional)" summary={markedLabel(foodGroups.length)}>
                <FoodGroupChips value={foodGroups} onChange={setFoodGroups} disabled={publishing} />
              </CollapsibleSection>

              {/* Análise nutricional por IA. Fica sempre montada (sem CollapsibleSection) para o
                  resultado não se perder se a pessoa rolar a tela ou mexer em outros campos. */}
              {showAnalysis && (
                <View style={[styles.analysisBox, { backgroundColor: colors.surface, borderColor: P.border }]}>
                  <View style={styles.analysisHeader}>
                    <Ionicons name="sparkles" size={16} color={P.main} />
                    <Text style={[styles.analysisTitle, { color: P.mid }]}>Análise nutricional com IA</Text>
                    <View style={[styles.premiumPill, { backgroundColor: P.deep }]}>
                      <Text style={[styles.premiumPillText, { color: P.accent }]}>PREMIUM</Text>
                    </View>
                  </View>
                  <MealAnalysisPanel
                    photoUri={photos[0]}
                    disabled={publishing}
                    onChange={setAnalysis}
                    onTags={handleTags}
                  />
                </View>
              )}
            </>
          )}

          {!isRecipePost && (
            <CollapsibleSection title="Feita com uma receita? (opcional)" summary={recipeLink?.title} defaultOpen={!!recipeLink}>
              <RecipeLinkField value={recipeLink} onChange={setRecipeLink} disabled={publishing} />
            </CollapsibleSection>
          )}

          <CollapsibleSection title={isRecipePost ? 'Esta receita atende a... (opcional)' : 'Esta refeição atende a... (opcional)'} summary={markedLabel(diets.length)} style={isRecipePost ? { marginTop: SPACING.md } : undefined}>
            <DietChips value={diets} onChange={setDiets} suggested={profile?.diets} disabled={publishing} />
            {profile?.diets?.length > 0 && <Text style={styles.photoCount}>Contorno colorido: dietas do seu perfil. Você marca o que a refeição realmente atende.</Text>}
          </CollapsibleSection>

          <TextInput
            style={styles.captionInput}
            value={caption}
            onChangeText={setCaption}
            placeholder={isRecipePost ? 'Conte algo sobre a receita... (opcional)' : 'Escreva uma legenda...'}
            placeholderTextColor={colors.textSubtitle}
            multiline
            maxLength={300}
          />
          <MentionSuggestions items={suggestions} onSelect={(item) => setCaption(prev => applySuggestion(prev, item))} />

          <View style={styles.divider} />

          {/* Ofensiva */}
          <StreakChip streak={profile?.streak} />

          <Text style={styles.hint}>
            {isRecipePost
              ? 'Sua receita será compartilhada no feed.'
              : 'Sua refeição será compartilhada no feed e alimentará sua ofensiva diária.'}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  publishText: { fontFamily: FONTS.bold, fontSize: 15, color: colors.primary },
  publishingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressText:  { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },

  content:     { padding: SPACING.md },

  thumbsRow:   { paddingTop: 8, paddingRight: 8 },
  thumbWrap:   { marginRight: 10 },
  thumb:       { width: 90, height: 90, borderRadius: 10, backgroundColor: colors.lightGray },
  removeBtn:   { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.background },
  addTile:     { width: 90, height: 90, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textSubtitle, alignItems: 'center', justifyContent: 'center' },
  photoCount:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 8 },
  sectionLabel:{ fontFamily: FONTS.medium, fontSize: 13, color: colors.textStrong, marginTop: SPACING.md, marginBottom: 6 },

  captionInput:{ fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong, minHeight: 90, textAlignVertical: 'top', paddingTop: 4, marginTop: SPACING.md },

  divider:     { height: 1, backgroundColor: colors.lightGray, marginVertical: SPACING.md },

  analysisBox:    { borderWidth: 1.5, borderRadius: 16, padding: 14, marginVertical: 12 },
  analysisHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  analysisTitle:  { fontFamily: FONTS.bold, fontSize: 14, flex: 1 },
  premiumPill:    { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  premiumPillText:{ fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 0.6 },

  streakChip:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streakBadge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  streakImg:   { position: 'absolute', width: 40, height: 40, resizeMode: 'contain' },
  streakBadgeNumber: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary, marginTop: -4, marginLeft: 0 },
  streakChipText: { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },

  hint:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginTop: SPACING.md },
});
