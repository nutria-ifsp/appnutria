// src/components/SettingsParts.js
//
// Peças das telas de Configurações: título de seção, linha com seta e linha com interruptor. Usadas
// pela tela principal de Configurações e pelas telas que saem dela (Notificações).

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, Switch, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS, SPACING, RADIUS } from '../theme';

export function SectionLabel({ label }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <Text style={styles.sectionLabel}>{label}</Text>;
}

export function SettingsRow({ icon, iconColor, label, labelColor, value, onPress, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.row, isLast && styles.rowLast]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={iconColor ?? colors.textStrong} />
      </View>
      <Text style={[styles.rowLabel, labelColor && { color: labelColor }]}>{label}</Text>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
      {onPress && <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />}
    </TouchableOpacity>
  );
}

export function SettingsSwitchRow({ icon, label, hint, value, onValueChange, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.row, isLast && styles.rowLast]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.textStrong} />
      </View>
      <View style={styles.rowTextWrap}>
        <Text style={[styles.rowLabel, styles.rowLabelInWrap]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.lightGray, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  sectionLabel: { fontFamily: FONTS.bold, fontSize: 12, color: colors.textSubtitle, letterSpacing: 0.5, marginTop: SPACING.lg, marginBottom: SPACING.xs, marginHorizontal: SPACING.md },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLast:  { borderBottomWidth: 0 },
  rowIcon:  { width: 24, alignItems: 'center' },
  rowLabel: { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
  rowTextWrap: { flex: 1 },
  // Dentro do contêiner em coluna o flex:1 do rótulo esticaria a linha (e o texto ficaria no topo)
  rowLabelInWrap: { flex: 0 },
  rowHint:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 2, lineHeight: 16 },
  rowValue: { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginRight: 4 },
});

// Cartão que agrupa as linhas (mesmo visual da tela principal)
export const makeCardStyle = (colors) => ({
  marginHorizontal: SPACING.md,
  backgroundColor: colors.surface,
  borderRadius: RADIUS.md,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden',
});
