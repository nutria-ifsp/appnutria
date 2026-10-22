// src/components/TermsCheckbox.js
//
// Aceite obrigatório: "Li e aceito os Termos de Uso e a Política de Privacidade", com link para o
// documento. Usado no cadastro e na tela de aceite (usuários já cadastrados).

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { TERMS_URL } from '../utils/terms';
import { FONTS } from '../theme';

export async function openTerms() {
  try {
    await WebBrowser.openBrowserAsync(TERMS_URL);
  } catch {
    // falha ao abrir o navegador não deve travar o cadastro
  }
}

export default function TermsCheckbox({ checked, onToggle, error }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View>
      <TouchableOpacity
        style={styles.row}
        onPress={onToggle}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
      >
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? colors.primary : colors.textSubtitle} />
        <Text style={styles.text}>
          Li e aceito os{' '}
          <Text style={styles.link} onPress={openTerms}>Termos de Uso e a Política de Privacidade</Text>.
        </Text>
      </TouchableOpacity>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  text:  { flex: 1, fontFamily: FONTS.regular, fontSize: 13.5, lineHeight: 20, color: colors.textStrong },
  link:  { fontFamily: FONTS.medium, color: colors.primary, textDecorationLine: 'underline' },
  error: { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.danger, marginTop: 6 },
});
