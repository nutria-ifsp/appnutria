// src/components/AIErrorView.js
//
// Tela mostrada quando uma análise ou sugestão de IA NÃO funciona: cenoura triste, uma
// mensagem explicando a falha e um botão que leva de volta à tela principal (o feed).
// Opcionalmente tem também "Tentar de novo" (quando `onRetry` é passado).
//
// Em desenvolvimento (Expo Go), mostra também o "detalhe técnico" do erro — assim dá para
// saber o motivo real da falha (chave inválida, cota esgotada, função não publicada...).
// Em produção (__DEV__ falso) esse detalhe não aparece para a pessoa.
//
// Uso:
//   <AIErrorView error={erro} onRetry={tentarDeNovo} />
// `error` pode ser um AIError (utils/aiApi.js) ou qualquer Error.

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { FONTS, SPACING, RADIUS } from '../theme';
import SadCarrot from './SadCarrot';

export default function AIErrorView({ error, title, message, onRetry, style }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const navigation = useNavigation();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);

  const text = message ?? error?.message ?? 'Não foi possível concluir a análise agora.';
  const detail = error?.detail ? `${error.code ? `[${error.code}] ` : ''}${error.detail}` : null;

  // "Tela principal" = o feed. O mesmo padrão de navegação já usado no ProfileTab.
  const goHome = () =>
    navigation.navigate('TabsRoot', { refresh: Date.now(), switchTab: 'feed', switchNonce: Date.now() });

  return (
    <View style={[styles.box, style]} accessibilityRole="alert">
      <SadCarrot size={110} />
      <Text style={styles.title}>{title ?? 'Ops! A IA não conseguiu terminar'}</Text>
      <Text style={styles.message}>{text}</Text>

      {__DEV__ && detail ? (
        <View style={styles.devBox}>
          <Text style={styles.devLabel}>Detalhe técnico (aparece só em desenvolvimento)</Text>
          <Text style={styles.devText} selectable>{detail}</Text>
        </View>
      ) : null}

      <TouchableOpacity style={styles.primaryBtn} onPress={goHome} activeOpacity={0.85} accessibilityRole="button">
        <Ionicons name="home-outline" size={17} color={P.onMain} />
        <Text style={styles.primaryText}>Voltar para a tela principal</Text>
      </TouchableOpacity>

      {onRetry ? (
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry} accessibilityRole="button">
          <Ionicons name="refresh" size={15} color={P.main} />
          <Text style={styles.retryText}>Tentar de novo</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  box:         { alignItems: 'center', paddingVertical: SPACING.lg, paddingHorizontal: SPACING.md, borderRadius: RADIUS.lg, backgroundColor: P.soft, borderWidth: 1, borderColor: P.border },
  title:       { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong, textAlign: 'center', marginTop: SPACING.sm },
  message:     { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', lineHeight: 21, marginTop: 8 },
  devBox:      { alignSelf: 'stretch', marginTop: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.sm, backgroundColor: colors.background, borderWidth: 1, borderColor: P.border },
  devLabel:    { fontFamily: FONTS.medium, fontSize: 11, color: P.main },
  devText:     { fontFamily: FONTS.regular, fontSize: 11.5, color: colors.textSubtitle, marginTop: 3, lineHeight: 16 },
  primaryBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', backgroundColor: P.main, paddingVertical: 14, borderRadius: RADIUS.md, marginTop: SPACING.md },
  primaryText: { fontFamily: FONTS.bold, fontSize: 14, color: P.onMain },
  retryBtn:    { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, marginTop: 4 },
  retryText:   { fontFamily: FONTS.bold, fontSize: 13.5, color: P.main },
});
