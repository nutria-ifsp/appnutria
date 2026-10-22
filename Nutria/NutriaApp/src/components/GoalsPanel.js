// src/components/GoalsPanel.js
//
// Meta da semana + estante de conquistas (uma badge por semana concluída, que dá para compartilhar).
// Usado na aba "Progresso" do perfil e na tela Metas (aberta por notificações). Não tem rolagem
// própria: quem usa coloca dentro de um ScrollView.

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import WeeklyPlateGoal from './WeeklyPlateGoal';
import GoalPickerModal from './GoalPickerModal';
import AchievementsShelf from './AchievementsShelf';
import AchievementModal from './AchievementModal';
import CollapsibleSection from './CollapsibleSection';
import { startOfWeek } from '../utils/foodGroups';
import { goalProgress, fetchEncouraged, DEFAULT_GOAL } from '../utils/weeklyGoals';
import { weekKey } from '../utils/weekKey';
import { FONTS, SPACING } from '../theme';

// onPosted: chamado depois de postar uma conquista no feed
export default function GoalsPanel({ onPosted }) {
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
        if (error) { console.warn('GoalsPanel.saveResult:', error.message); return; }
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

  if (loading) return <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />;

  return (
    <View>
      <CollapsibleSection title="Metas" headerStyle={styles.sectionHeader}>
        <WeeklyPlateGoal goalKey={goalKey} posts={posts} encouraged={encouraged} onChange={handleChangeGoal} />
      </CollapsibleSection>

      <CollapsibleSection title="Conquistas" summary={results.length ? `${results.length}` : undefined} headerStyle={styles.sectionHeader}>
        <Text style={styles.sectionHint}>Cada meta semanal concluída vira uma conquista. Toque numa para compartilhar.</Text>
        <AchievementsShelf results={results} onPick={setOpenAchievement} />
      </CollapsibleSection>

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
        onPosted={() => { setOpenAchievement(null); onPosted?.(); }}
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  sectionHeader: { paddingHorizontal: SPACING.md },
  sectionHint: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18, color: colors.textSubtitle, paddingHorizontal: SPACING.md, marginBottom: 10 },
});
