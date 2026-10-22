// src/components/PlateSummary.js
//
// Grupos alimentares marcados no post: o nome de cada um com a bolinha da sua cor. O
// desenho do prato fica só na meta da semana, no perfil. Não mostra nada se o post não
// tem marcação.

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { normalizeGroups, getFoodGroup } from '../utils/foodGroups';
import { FONTS } from '../theme';

export default function PlateSummary({ groups }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const list = useMemo(() => normalizeGroups(groups), [groups]);
  if (list.length === 0) return null;

  return (
    <View style={styles.row}>
      {list.map((key) => {
        const g = getFoodGroup(key);
        return (
          <View key={key} style={styles.item}>
            <View style={[styles.dot, { backgroundColor: g.color }]} />
            <Text style={styles.text}>{g.short}</Text>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  row:  { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 3, marginBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot:  { width: 8, height: 8, borderRadius: 4 },
  text: { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },
});
