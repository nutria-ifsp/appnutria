// src/components/DietChips.js
//
// Seleção MÚLTIPLA de dietas e restrições. Usada no perfil alimentar (`profile`: nomes da pessoa)
// e ao postar (nomes dos selos da refeição). `suggested` destaca com contorno as dietas do perfil
// da pessoa, como sugestão para marcar no post. Quebra em linhas, sem rolagem lateral.

import React, { useMemo, useCallback } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { DIETS, normalizeDiets } from '../utils/diets';
import { FONTS } from '../theme';

export default function DietChips({ value, onChange, suggested, profile = false, disabled, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const selected = useMemo(() => new Set(value ?? []), [value]);
  const hint = useMemo(() => new Set(suggested ?? []), [suggested]);

  const toggle = useCallback((key) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key); else next.add(key);
    onChange(normalizeDiets([...next]));
  }, [selected, onChange]);

  return (
    <View style={[styles.wrap, style]}>
      {DIETS.map((d) => {
        const active = selected.has(d.key);
        const suggest = !active && hint.has(d.key);
        return (
          <TouchableOpacity
            key={d.key}
            style={[
              styles.chip,
              suggest && { borderColor: d.color },
              active && { backgroundColor: d.color, borderColor: d.color },
            ]}
            onPress={() => toggle(d.key)}
            disabled={disabled}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active }}
            accessibilityLabel={profile ? d.label : d.badge}
          >
            <View style={styles.iconBox}>
              <Ionicons name={active ? 'checkmark' : d.icon} size={14} color={active ? '#FFF' : d.color} />
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>{profile ? d.label : d.badge}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.lightGray, borderWidth: 1.5, borderColor: 'transparent' },
  iconBox:     { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  label:       { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  labelActive: { color: '#FFF' },
});
