// src/components/WeeklyPlateGoal.js
//
// Meta da semana no perfil: "variedade no prato". Um prato dividido nas 5 fatias fixas
// (vegetais, frutas, proteína, carboidrato e gordura boa); a fatia fica colorida quando o
// grupo foi marcado em algum post da semana (segunda a domingo) e vazia enquanto não. Ao
// lado, a lista dos grupos. O ultraprocessado não entra: não conta a favor nem contra.
//
// Concluída a meta, o cartão só muda de estado (sem animação nem conquista, que ficam
// numa issue própria).

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import PlateIndicator from './PlateIndicator';
import { GOAL_GROUPS, weeklyProgress } from '../utils/foodGroups';
import { FONTS, SPACING } from '../theme';

const SLOTS = GOAL_GROUPS.map(g => g.key);

export default function WeeklyPlateGoal({ posts }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const progress = useMemo(() => weeklyProgress(posts), [posts]);
  const reached = useMemo(() => new Set(progress.reached), [progress]);

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <PlateIndicator groups={progress.reached} slots={SLOTS} size={112} />

        <View style={styles.side}>
          <Text style={styles.title}>Meta da semana</Text>
          <Text style={[styles.count, progress.done && { color: colors.secondary }]}>
            {progress.reached.length} de {progress.total} grupos
          </Text>

          <View style={styles.legend}>
            {GOAL_GROUPS.map((g) => {
              const on = reached.has(g.key);
              return (
                <View key={g.key} style={styles.legendRow}>
                  <View style={[styles.dot, on ? { backgroundColor: g.color } : { borderColor: colors.textSubtitle + '88', borderWidth: 1.5 }]} />
                  <Text style={[styles.legendText, on && styles.legendTextOn]} numberOfLines={1}>{g.short}</Text>
                  {on && <Ionicons name="checkmark" size={13} color={g.color} />}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <Text style={[styles.hint, progress.done && { color: colors.secondary }]}>
        {progress.done
          ? 'Meta da semana concluída! Você variou o prato em todos os grupos.'
          : 'Variedade no prato: marque os grupos nas suas refeições ao postar.'}
      </Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card:          { marginHorizontal: SPACING.md, marginBottom: SPACING.md, padding: 14, borderRadius: 14, backgroundColor: colors.lightGray },
  top:           { flexDirection: 'row', alignItems: 'center', gap: 16 },
  side:          { flex: 1 },
  title:         { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  count:         { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, marginTop: 1 },
  legend:        { marginTop: 8, gap: 3 },
  legendRow:     { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot:           { width: 10, height: 10, borderRadius: 5 },
  legendText:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },
  legendTextOn:  { fontFamily: FONTS.medium, color: colors.textStrong },
  hint:          { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 12, lineHeight: 17 },
});
