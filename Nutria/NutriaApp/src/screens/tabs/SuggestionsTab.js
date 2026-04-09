// src/screens/tabs/SuggestionsTab.js
// Placeholder — será implementado na próxima entrega.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING } from '../../theme';

export default function SuggestionsTab() {
  return (
    <View style={styles.container}>
      <Ionicons name="nutrition-outline" size={64} color={COLORS.lightGray} />
      <Text style={styles.title}>Sugestões do Dia</Text>
      <Text style={styles.subtitle}>
        Em breve você terá sugestões de refeições personalizadas conforme seu objetivo.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: SPACING.xl },
  title:     { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textStrong, marginTop: SPACING.md, marginBottom: SPACING.xs, textAlign: 'center' },
  subtitle:  { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center', lineHeight: 22, maxWidth: 280 },
});
