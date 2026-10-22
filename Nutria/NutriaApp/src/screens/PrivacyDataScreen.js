// src/screens/PrivacyDataScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Configurações → Privacidade e dados (LGPD): quais dados o app guarda, serviços de terceiros, seus
// direitos, exportação dos dados (arquivo JSON entregue pelo compartilhamento do celular), contato de
// privacidade e o caminho para excluir a conta.

import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Linking, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import { supabase } from '../../supabase';
import { openTerms } from '../components/TermsCheckbox';
import { DATA_INVENTORY, THIRD_PARTIES, PRIVACY_CONTACT_EMAIL } from '../utils/terms';
import { FONTS, SPACING, RADIUS } from '../theme';

function SectionTitle({ children }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <Text style={styles.section}>{children}</Text>;
}

function ActionRow({ icon, label, hint, onPress, busy, danger, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const color = danger ? colors.danger : colors.textStrong;
  return (
    <TouchableOpacity style={[styles.row, isLast && styles.rowLast]} onPress={onPress} disabled={busy} activeOpacity={0.7} accessibilityRole="button">
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.primary} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color }]}>{label}</Text>
        {!!hint && <Text style={styles.rowHint}>{hint}</Text>}
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />}
    </TouchableOpacity>
  );
}

export default function PrivacyDataScreen({ navigation }) {
  const { colors } = useTheme();
  const { profile } = useUser();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke('export-my-data');
      if (error) throw error;

      const day = new Date().toISOString().slice(0, 10);
      const file = new File(Paths.cache, `nutria-meus-dados-${day}.json`);
      file.create({ overwrite: true });
      file.write(JSON.stringify(data, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Exportar meus dados' });
      } else {
        Alert.alert('Compartilhamento indisponível', 'Este aparelho não consegue compartilhar arquivos.');
      }
    } catch (e) {
      console.warn('PrivacyDataScreen.export:', e?.message);
      Alert.alert('Não foi possível exportar', 'Tente novamente em instantes.');
    } finally {
      setExporting(false);
    }
  };

  const handleContact = () => {
    Linking.openURL(`mailto:${PRIVACY_CONTACT_EMAIL}?subject=${encodeURIComponent('Privacidade e dados no Nutria')}`)
      .catch(() => Alert.alert('Contato de privacidade', PRIVACY_CONTACT_EMAIL));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Privacidade e dados</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Aqui você vê quais dados o Nutria guarda, pode levar uma cópia deles com você e decidir sobre a sua conta.
        </Text>

        <SectionTitle>Seus direitos</SectionTitle>
        <View style={styles.card}>
          <ActionRow
            icon="download-outline"
            label="Exportar meus dados"
            hint="Gera um arquivo com perfil, posts, comentários, curtidas, seguidores e mais, e abre o compartilhamento do celular."
            onPress={handleExport}
            busy={exporting}
          />
          <ActionRow icon="create-outline" label="Corrigir meus dados" hint="Edite o perfil e os dados corporais quando quiser." onPress={() => navigation.navigate('EditProfile')} />
          <ActionRow icon="trash-outline" label="Excluir minha conta" hint="Apaga a conta, os posts e as fotos de verdade." onPress={() => navigation.navigate('DeleteAccount')} danger isLast />
        </View>

        <SectionTitle>Quais dados guardamos</SectionTitle>
        <View style={styles.card}>
          {DATA_INVENTORY.map((d, i) => (
            <View key={d.title} style={[styles.row, i === DATA_INVENTORY.length - 1 && styles.rowLast]}>
              <Ionicons name={d.icon} size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowLabel}>{d.title}</Text>
                <Text style={styles.rowHint}>{d.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <SectionTitle>Serviços de terceiros</SectionTitle>
        <View style={styles.card}>
          {THIRD_PARTIES.map((t, i) => (
            <View key={t.name} style={[styles.row, i === THIRD_PARTIES.length - 1 && styles.rowLast]}>
              <Ionicons name="server-outline" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowLabel}>{t.name}</Text>
                <Text style={styles.rowHint}>{t.text}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={styles.footnote}>
          Hoje o app não usa análise de uso (analytics) nem relatório de erros. Se isso mudar, avisaremos aqui e você poderá desligar.
        </Text>

        <SectionTitle>Documentos e contato</SectionTitle>
        <View style={styles.card}>
          <ActionRow icon="document-text-outline" label="Termos de Uso e Política de Privacidade" onPress={openTerms} />
          <ActionRow icon="mail-outline" label="Falar sobre privacidade" hint={PRIVACY_CONTACT_EMAIL} onPress={handleContact} isLast />
        </View>
        {!!profile?.terms_accepted_at && (
          <Text style={styles.footnote}>
            Aceite registrado em {new Date(profile.terms_accepted_at).toLocaleDateString('pt-BR')}
            {profile.terms_version ? ` (versão ${profile.terms_version})` : ''}.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  content:     { padding: SPACING.md, paddingBottom: 40 },
  intro:       { fontFamily: FONTS.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSubtitle, marginBottom: 6 },
  section:     { fontFamily: FONTS.bold, fontSize: 12, letterSpacing: 0.6, color: colors.textSubtitle, marginTop: 20, marginBottom: 8, textTransform: 'uppercase' },
  card:        { backgroundColor: colors.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row:         { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLast:     { borderBottomWidth: 0 },
  rowLabel:    { fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong },
  rowHint:     { fontFamily: FONTS.regular, fontSize: 12.5, lineHeight: 17, color: colors.textSubtitle, marginTop: 2 },
  footnote:    { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: colors.textSubtitle, marginTop: 10 },
});
