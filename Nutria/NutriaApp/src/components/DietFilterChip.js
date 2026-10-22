// src/components/DietFilterChip.js
//
// Interruptor em forma de chip: "Compatível com a minha dieta". Liga o filtro que mostra só
// posts marcados com TODAS as dietas do perfil da pessoa. Só faz sentido para quem tem dietas
// no perfil (quem usa decide isso).

import React, { useMemo } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme';

export default function DietFilterChip({ value, onChange, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={[styles.chip, value && styles.chipOn, style]}
      onPress={() => onChange(!value)}
      activeOpacity={0.8}
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value }}
      accessibilityLabel="Compatível com a minha dieta"
    >
      <Ionicons name={value ? 'checkmark-circle' : 'restaurant-outline'} size={15} color={value ? '#FFFFFF' : colors.primary} />
      <Text style={[styles.text, value && styles.textOn]}>Compatível com a minha dieta</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  chip:   { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: 'transparent' },
  chipOn: { backgroundColor: colors.primary },
  text:   { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary },
  textOn: { color: '#FFFFFF' },
});
