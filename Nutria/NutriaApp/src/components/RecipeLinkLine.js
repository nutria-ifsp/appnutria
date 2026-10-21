// src/components/RecipeLinkLine.js
//
// Linha "Feito com a receita X de @autor" numa refeição ligada a uma receita; toca para abrir a
// receita. Se a receita foi apagada, mostra "Feito com uma receita que foi removida".

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme';

export default function RecipeLinkLine({ link, removed, onPress, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  if (link) {
    return (
      <TouchableOpacity style={[styles.line, style]} onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Abrir a receita ${link.title}`}>
        <Ionicons name="book-outline" size={14} color={colors.primary} />
        <Text style={styles.text} numberOfLines={2}>
          Feito com a receita <Text style={styles.strong}>{link.title}</Text>{link.author ? ` de @${link.author}` : ''}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={colors.textSubtitle} />
      </TouchableOpacity>
    );
  }
  if (removed) {
    return (
      <View style={[styles.line, style]}>
        <Ionicons name="book-outline" size={14} color={colors.textSubtitle} />
        <Text style={[styles.text, { color: colors.textSubtitle }]}>Feito com uma receita que foi removida</Text>
      </View>
    );
  }
  return null;
}

const makeStyles = (colors) => StyleSheet.create({
  line:   { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  text:   { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: colors.textStrong },
  strong: { fontFamily: FONTS.bold },
});
