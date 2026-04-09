// src/screens/tabs/GroupsTab.js
// Placeholder — será implementado na próxima entrega.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING } from '../../theme';

export default function GroupsTab() {
  return (
    <View style={styles.container}>
      <Ionicons name="people-outline" size={64} color={COLORS.lightGray} />
      <Text style={styles.title}>Grupos Nutria</Text>
      <Text style={styles.subtitle}>
        Em breve você poderá criar e entrar em grupos para compartilhar sua jornada com amigos.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: SPACING.xl },
  title:     { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textStrong, marginTop: SPACING.md, marginBottom: SPACING.xs, textAlign: 'center' },
  subtitle:  { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center', lineHeight: 22, maxWidth: 280 },
});
