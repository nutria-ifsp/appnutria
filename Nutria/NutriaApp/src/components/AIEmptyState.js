// src/components/AIEmptyState.js
//
// Estado vazio dos recursos Premium (sugestões e despensa): um ícone grande dentro de um
// círculo roxo, um título e uma mensagem curta — para a tela não ficar "vazia e sem graça"
// enquanto ainda não há conteúdo.
//
// Uso:
//   <AIEmptyState icon="basket-outline" title="Sua despensa está vazia"
//                 message="Adicione os alimentos que você tem em casa…" />
// Opcional: actionLabel + onAction mostram um botão roxo embaixo.

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { FONTS, SPACING, RADIUS } from '../theme';

export default function AIEmptyState({ icon = 'sparkles-outline', title, message, actionLabel, onAction, style }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);

  return (
    <View style={[styles.box, style]}>
      <View style={styles.outerCircle}>
        <View style={styles.innerCircle}>
          <Ionicons name={icon} size={38} color={P.main} />
        </View>
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.btn} onPress={onAction} activeOpacity={0.85} accessibilityRole="button">
          <Text style={styles.btnText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  box:         { alignItems: 'center', paddingVertical: SPACING.xl ?? 32, paddingHorizontal: SPACING.lg },
  outerCircle: { width: 120, height: 120, borderRadius: 60, backgroundColor: P.soft, alignItems: 'center', justifyContent: 'center' },
  innerCircle: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.background, borderWidth: 1.5, borderColor: P.border, alignItems: 'center', justifyContent: 'center' },
  title:       { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong, textAlign: 'center', marginTop: SPACING.md },
  message:     { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', lineHeight: 21, marginTop: 8 },
  btn:         { backgroundColor: P.main, paddingVertical: 12, paddingHorizontal: 22, borderRadius: RADIUS.md, marginTop: SPACING.md },
  btnText:     { fontFamily: FONTS.bold, fontSize: 14, color: P.onMain },
});
