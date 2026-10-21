// src/components/DietBadges.js
//
// Selos de dieta (somente leitura): no perfil público e nos posts. Não mostra nada se a lista
// estiver vazia. `compact` deixa os selos menores (posts).

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getDiet, normalizeDiets } from '../utils/diets';
import { FONTS } from '../theme';

export default function DietBadges({ diets, compact = false, profile = false, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors, compact), [colors, compact]);
  const list = useMemo(() => normalizeDiets(diets).map(getDiet).filter(Boolean), [diets]);
  if (list.length === 0) return null;

  return (
    <View style={[styles.wrap, style]}>
      {list.map((d) => (
        <View key={d.key} style={[styles.badge, { borderColor: d.color + '88', backgroundColor: d.color + '1F' }]}>
          <Ionicons name={d.icon} size={compact ? 11 : 13} color={d.color} />
          <Text style={styles.text}>{profile ? d.label.replace(/ \(.*\)/, '') : d.badge}</Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors, compact) => StyleSheet.create({
  wrap:  { flexDirection: 'row', flexWrap: 'wrap', gap: compact ? 5 : 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: compact ? 2 : 3, paddingHorizontal: compact ? 7 : 9, borderRadius: 12, borderWidth: 1 },
  text:  { fontFamily: FONTS.medium, fontSize: compact ? 11 : 12, color: colors.textStrong },
});
