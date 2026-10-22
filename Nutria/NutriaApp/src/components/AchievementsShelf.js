// src/components/AchievementsShelf.js
//
// Grade com as conquistas (uma por semana de meta concluída); toque abre o detalhe/compartilhar.
// Sempre mostra ao menos duas fileiras, com espaços vazios para as próximas.

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import AchievementBadge from './AchievementBadge';
import { achievementFor, shortWeek } from '../utils/achievements';
import { FONTS, SPACING } from '../theme';

const COLUMNS = 3;
const MIN_SLOTS = 6;

export default function AchievementsShelf({ results, onPick }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const slots = useMemo(() => {
    const total = Math.max(MIN_SLOTS, Math.ceil(results.length / COLUMNS) * COLUMNS);
    return Array.from({ length: total }, (_, i) => results[i] ?? null);
  }, [results]);

  return (
    <View style={styles.grid}>
      {slots.map((r, i) => (
        <TouchableOpacity
          key={r?.week_start ?? `empty${i}`}
          style={styles.cell}
          disabled={!r}
          onPress={() => onPick(r)}
          activeOpacity={0.7}
          accessibilityRole={r ? 'button' : undefined}
          accessibilityLabel={r ? `Conquista ${achievementFor(r.goal).name}` : 'Conquista ainda não conquistada'}
        >
          <AchievementBadge result={r} size={64} />
          {r && (
            <>
              <Text style={styles.name} numberOfLines={2}>{achievementFor(r.goal).name}</Text>
              <Text style={styles.date}>{shortWeek(r.week_start)}</Text>
            </>
          )}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.md },
  cell: { width: `${100 / COLUMNS}%`, alignItems: 'center', paddingVertical: 8, minHeight: 110 },
  name: { fontFamily: FONTS.medium, fontSize: 12, lineHeight: 15, color: colors.textStrong, textAlign: 'center', marginTop: 6 },
  date: { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 1 },
});
