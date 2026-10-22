// src/screens/GoalsScreen.js
//
// Tela de metas (aberta pelo perfil ou pela notificação de meta concluída): a meta da semana e a
// estante de conquistas (uma badge por semana concluída, que dá para compartilhar).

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
import AchievementsShelf from '../components/AchievementsShelf';
import AchievementModal from '../components/AchievementModal';
import { startOfWeek } from '../utils/foodGroups';
import { goalProgress, fetchEncouraged, DEFAULT_GOAL } from '../utils/weeklyGoals';
import { weekKey } from '../utils/weekKey';
import { FONTS, SPACING } from '../theme';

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
  const [openAchievement, setOpenAchievement] = useState(null);

  const thisWeek = weekKey();

  const load = useCallback(async () => {
    if (!userId) return;
    const since = startOfWeek().toISOString();
    const [postsRes, resultsRes, enc] = await Promise.all([
      supabase.from('posts').select('created_at, food_groups, meal_type, post_type').eq('user_id', userId).gte('created_at', since),
      supabase.from('weekly_goal_results').select('week_start, goal, completed_at')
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

  // Meta da semana fechada: guarda a conquista (uma vez por semana)
  const alreadySaved = results.some(r => r.week_start === thisWeek);
  useEffect(() => {
    if (loading || !userId || !progress.done || alreadySaved) return;
    supabase.from('weekly_goal_results')
      .upsert({ user_id: userId, week_start: thisWeek, goal: goalKey }, { onConflict: 'user_id,week_start', ignoreDuplicates: true })
      .then(({ error }) => {
        if (error) { console.warn('GoalsScreen.saveResult:', error.message); return; }
        load();
      });
  }, [loading, userId, progress.done, alreadySaved, thisWeek, goalKey, load]);

  // Meta concluída na semana: não troca até segunda (a conquista já foi ganha com ela)
  const locked = progress.done || alreadySaved;
  const handleChangeGoal = useCallback(() => {
    if (locked) {
      Alert.alert('Meta concluída!', 'Você já ganhou a conquista desta semana. Escolha uma nova meta na segunda-feira.');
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

          <Text style={styles.section}>Conquistas</Text>
          <Text style={styles.sectionHint}>Cada meta semanal concluída vira uma conquista. Toque numa para compartilhar.</Text>
          <AchievementsShelf results={results} onPick={setOpenAchievement} />
        </ScrollView>
      )}

      <GoalPickerModal
        visible={pickerOpen}
        current={goalKey}
        onSelect={handleSelectGoal}
        onClose={() => setPickerOpen(false)}
      />
      <AchievementModal
        result={openAchievement}
        username={profile?.username}
        userId={userId}
        onClose={() => setOpenAchievement(null)}
        onPosted={() => { setOpenAchievement(null); navigation.navigate('TabsRoot', { refresh: Date.now() }); }}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  content:     { paddingTop: SPACING.md, paddingBottom: 40 },
  section:     { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, paddingHorizontal: SPACING.md, marginTop: 16 },
  sectionHint: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18, color: colors.textSubtitle, paddingHorizontal: SPACING.md, marginTop: 2, marginBottom: 10 },
});
