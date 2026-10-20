// src/screens/GoalsScreen.js
//
// Tela de metas (aberta pelo perfil ou pela notificação de meta concluída): a meta da semana, a
// receita da semana — o prato vai sendo montado conforme a meta avança — e a estante com as
// receitas das semanas concluídas.

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import WeeklyPlateGoal from '../components/WeeklyPlateGoal';
import GoalPickerModal from '../components/GoalPickerModal';
import RecipePlate from '../components/RecipePlate';
import RecipeModal from '../components/RecipeModal';
import { startOfWeek } from '../utils/foodGroups';
import { goalProgress, getGoalType, fetchEncouraged, DEFAULT_GOAL } from '../utils/weeklyGoals';
import { INGREDIENT_SLOTS, getRecipe, recipeForWeek, revealedCount, weekKey } from '../utils/recipes';
import { FONTS, SPACING } from '../theme';

const formatWeek = (key) => {
  const [, m, d] = key.split('-');
  return `Semana de ${d}/${m}`;
};

// Receita já conquistada, na estante
function ShelfItem({ result, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const recipe = getRecipe(result.recipe_id) ?? recipeForWeek(result.week_start);
  return (
    <TouchableOpacity style={styles.shelfItem} onPress={() => onPress(recipe)} activeOpacity={0.7} accessibilityRole="button">
      <RecipePlate recipe={recipe} revealed={INGREDIENT_SLOTS} size={92} />
      <Text style={styles.shelfName} numberOfLines={2}>{recipe.name}</Text>
      <Text style={styles.shelfWeek}>{formatWeek(result.week_start)}</Text>
    </TouchableOpacity>
  );
}

export default function GoalsScreen({ navigation }) {
  const { profile, session, updateProfile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;
  const goalKey = profile?.weekly_goal ?? DEFAULT_GOAL;

  const [posts, setPosts] = useState([]);
  const [encouraged, setEncouraged] = useState(0);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openRecipe, setOpenRecipe] = useState(null);   // { recipe, unlocked }

  const thisWeek = weekKey();
  const recipe = useMemo(() => recipeForWeek(thisWeek), [thisWeek]);

  const load = useCallback(async () => {
    if (!userId) return;
    const since = startOfWeek().toISOString();
    const [postsRes, resultsRes, enc] = await Promise.all([
      supabase.from('posts').select('created_at, food_groups, meal_type').eq('user_id', userId).gte('created_at', since),
      supabase.from('weekly_goal_results').select('week_start, goal, recipe_id, completed_at')
        .eq('user_id', userId).order('week_start', { ascending: false }),
      fetchEncouraged(userId).catch(() => 0),
    ]);
    setPosts(postsRes.data ?? []);
    setResults(resultsRes.data ?? []);
    setEncouraged(enc);
    setLoading(false);
  }, [userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const progress = useMemo(() => goalProgress(goalKey, { posts, encouraged }), [goalKey, posts, encouraged]);
  const revealed = revealedCount(progress.reached.length, progress.total);

  // Meta da semana fechada: guarda a receita na estante (uma vez por semana)
  const alreadySaved = results.some(r => r.week_start === thisWeek);
  useEffect(() => {
    if (loading || !userId || !progress.done || alreadySaved) return;
    supabase.from('weekly_goal_results')
      .upsert({ user_id: userId, week_start: thisWeek, goal: goalKey, recipe_id: recipe.id }, { onConflict: 'user_id,week_start', ignoreDuplicates: true })
      .then(({ error }) => {
        if (error) { console.warn('GoalsScreen.saveResult:', error.message); return; }
        load();
      });
  }, [loading, userId, progress.done, alreadySaved, thisWeek, goalKey, recipe.id, load]);

  // Meta concluída na semana: não troca até segunda (a receita já foi conquistada com ela)
  const locked = progress.done || alreadySaved;
  const handleChangeGoal = useCallback(() => {
    if (locked) {
      Alert.alert('Meta concluída!', 'Você já conquistou a receita desta semana. Na segunda-feira você escolhe uma nova meta.');
      return;
    }
    setPickerOpen(true);
  }, [locked]);

  const handleSelectGoal = useCallback(async (key) => {
    setPickerOpen(false);
    if (key === goalKey) return;
    const { error } = await updateProfile({ weekly_goal: key });
    if (error) Alert.alert('Não foi possível trocar a meta', 'Tente novamente em instantes.');
  }, [goalKey, updateProfile]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Metas</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <WeeklyPlateGoal goalKey={goalKey} posts={posts} encouraged={encouraged} onChange={handleChangeGoal} />
          <Text style={styles.help}>{getGoalType(goalKey).help}</Text>

          {/* ── Receita da semana ─────────────────────────────────────── */}
          <Text style={styles.section}>Receita da semana</Text>
          <TouchableOpacity
            style={styles.recipeCard}
            onPress={() => setOpenRecipe({ recipe, unlocked: progress.done })}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <RecipePlate recipe={recipe} revealed={revealed} size={132} />
            <View style={styles.recipeSide}>
              <Text style={styles.recipeName}>{recipe.name}</Text>
              <Text style={styles.recipeCount}>{revealed} de {INGREDIENT_SLOTS} ingredientes no prato</Text>
              <Text style={styles.recipeHint}>
                {progress.done
                  ? 'Receita conquistada! Toque para ver o modo de preparo.'
                  : 'Avance na meta da semana para ganhar os ingredientes e liberar a receita.'}
              </Text>
            </View>
          </TouchableOpacity>

          {/* ── Estante ──────────────────────────────────────────────── */}
          <Text style={styles.section}>Estante de receitas</Text>
          {results.length === 0 ? (
            <Text style={styles.empty}>
              Cada semana de meta concluída guarda uma receita aqui. A primeira pode ser a desta semana!
            </Text>
          ) : (
            <View style={styles.shelf}>
              {results.map(r => (
                <ShelfItem key={r.week_start} result={r} onPress={(rec) => setOpenRecipe({ recipe: rec, unlocked: true })} />
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <GoalPickerModal
        visible={pickerOpen}
        current={goalKey}
        onSelect={handleSelectGoal}
        onClose={() => setPickerOpen(false)}
      />
      <RecipeModal recipe={openRecipe?.recipe} unlocked={!!openRecipe?.unlocked} onClose={() => setOpenRecipe(null)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  content:     { paddingTop: SPACING.md, paddingBottom: 40 },
  help:        { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, lineHeight: 18, paddingHorizontal: SPACING.lg, marginBottom: SPACING.md },
  section:     { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, paddingHorizontal: SPACING.md, marginTop: 8, marginBottom: 10 },
  recipeCard:  { flexDirection: 'row', alignItems: 'center', gap: 16, marginHorizontal: SPACING.md, padding: 14, borderRadius: 14, backgroundColor: colors.lightGray },
  recipeSide:  { flex: 1 },
  recipeName:  { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },
  recipeCount: { fontFamily: FONTS.medium, fontSize: 12.5, color: colors.primary, marginTop: 4 },
  recipeHint:  { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: colors.textSubtitle, marginTop: 6 },
  empty:       { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19, color: colors.textSubtitle, paddingHorizontal: SPACING.lg },
  shelf:       { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.md, gap: 14 },
  shelfItem:   { width: 104, alignItems: 'center' },
  shelfName:   { fontFamily: FONTS.medium, fontSize: 12, color: colors.textStrong, textAlign: 'center', marginTop: 6 },
  shelfWeek:   { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 1 },
});
