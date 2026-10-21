// src/components/CollapsibleSection.js
//
// Seção com título que abre e fecha ao tocar (setinha à direita). Fechada, mostra um resumo do
// que está marcado ("2 marcados"), para a pessoa saber o que escolheu sem abrir. Usada nos
// filtros do post (tipo de refeição, grupos alimentares e dietas), na criação e na edição.

import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme';

export default function CollapsibleSection({ title, summary, defaultOpen = true, children, style, headerStyle }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View style={[styles.wrap, style]}>
      <TouchableOpacity
        style={[styles.header, headerStyle]}
        onPress={() => setOpen(o => !o)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}${open ? ', aberta' : ', fechada'}`}
      >
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {!open && !!summary && <Text style={styles.summary} numberOfLines={1}>{summary}</Text>}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSubtitle} />
      </TouchableOpacity>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap:    { borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  header:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  title:   { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  summary: { flex: 1, textAlign: 'right', fontFamily: FONTS.medium, fontSize: 12.5, color: colors.primary },
  body:    { paddingBottom: 12 },
});

// Resumo padrão da seção fechada: "2 marcados" (nada marcado = sem resumo)
export const markedLabel = (n) => (n ? `${n} ${n === 1 ? 'marcado' : 'marcados'}` : undefined);
