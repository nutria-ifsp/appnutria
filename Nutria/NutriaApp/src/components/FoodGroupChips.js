// src/components/FoodGroupChips.js
//
// Seleção MÚLTIPLA dos grupos alimentares presentes no prato (opcional). Cada chip tem a
// bolinha da cor do grupo; ao marcar, o chip fica preenchido com a cor. Quebra em linhas
// em vez de rolar para o lado, para todas as opções ficarem visíveis.

import React, { useMemo, useCallback } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FOOD_GROUPS, normalizeGroups } from '../utils/foodGroups';
import { FONTS } from '../theme';

export default function FoodGroupChips({ value, onChange, disabled, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const selected = useMemo(() => new Set(value ?? []), [value]);

  const toggle = useCallback((key) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key); else next.add(key);
    onChange(normalizeGroups([...next]));   // sempre na ordem do prato, sem repetir
  }, [selected, onChange]);

  return (
    <View style={[styles.wrap, style]}>
      {FOOD_GROUPS.map((g) => {
        const active = selected.has(g.key);
        return (
          <TouchableOpacity
            key={g.key}
            style={[styles.chip, active && { backgroundColor: g.color, borderColor: g.color }]}
            onPress={() => toggle(g.key)}
            disabled={disabled}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active }}
            accessibilityLabel={g.label}
          >
            <View style={styles.iconBox}>
              {active
                ? <Ionicons name="checkmark" size={14} color="#FFF" />
                : <View style={[styles.dot, { backgroundColor: g.color }]} />}
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>{g.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.lightGray, borderWidth: 1, borderColor: 'transparent' },
  iconBox:     { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  dot:         { width: 10, height: 10, borderRadius: 5 },
  label:       { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  labelActive: { color: '#FFF' },
});
