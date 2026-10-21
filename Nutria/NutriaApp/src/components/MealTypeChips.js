// src/components/MealTypeChips.js
//
// Seleção do tipo de refeição em chips horizontais. Tocar no chip já selecionado
// limpa a escolha (o tipo é opcional). Também serve de filtro: com `allLabel`, o
// primeiro chip ("Todas") representa "sem filtro" (value = null).

import React, { useMemo } from 'react';
import { ScrollView, TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { MEAL_TYPES } from '../utils/mealTypes';
import { FONTS } from '../theme';

export default function MealTypeChips({ value, onChange, disabled, allLabel, contentStyle }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const chips = allLabel
    ? [{ key: null, label: allLabel, icon: 'apps-outline' }, ...MEAL_TYPES]
    : MEAL_TYPES;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.row, contentStyle]}
    >
      {chips.map((m) => {
        const active = value === m.key;
        return (
          <TouchableOpacity
            key={String(m.key)}
            style={[styles.chip, active && styles.chipActive]}
            // Sem allLabel, tocar de novo no chip ativo limpa a escolha
            onPress={() => onChange(active && !allLabel ? null : m.key)}
            disabled={disabled}
            activeOpacity={0.8}
          >
            <View style={styles.iconBox}>
              <Ionicons name={m.icon} size={14} color={active ? '#FFF' : colors.textSubtitle} />
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>{m.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  row:         { gap: 8, paddingVertical: 4, paddingRight: 8 },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.lightGray, borderWidth: 1, borderColor: 'transparent' },
  chipActive:  { backgroundColor: colors.primary },
  iconBox:     { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  label:       { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  labelActive: { color: '#FFF' },
});
