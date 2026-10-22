// src/screens/TermsGateScreen.js
//
// Aceite dos Termos de Uso e da Política de Privacidade para quem já tem conta: aparece na próxima
// abertura do app e sempre que a versão do termo (src/utils/terms.js) muda. Enquanto a pessoa não
// aceita, o app não abre; ela também pode sair da conta.

import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../../supabase';
import TermsCheckbox from '../components/TermsCheckbox';
import { TERMS_VERSION, DATA_INVENTORY, acceptTerms } from '../utils/terms';
import { FONTS, SPACING } from '../theme';

export default function TermsGateScreen() {
  const { session, setProfile } = useUser();
  const { signOut } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Quem acabou de aceitar no cadastro pode ter chegado aqui por uma corrida de leitura do perfil:
  // confere no banco antes de pedir de novo
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    supabase.from('profiles').select('terms_version, terms_accepted_at').eq('id', userId).single()
      .then(({ data }) => {
        if (data?.terms_version === TERMS_VERSION) setProfile(prev => (prev ? { ...prev, ...data } : prev));
      });
  }, [session?.user?.id, setProfile]);

  const handleAccept = async () => {
    if (!checked) { setError('Para continuar, aceite os Termos de Uso e a Política de Privacidade.'); return; }
    setSaving(true);
    const { error: err } = await acceptTerms();
    setSaving(false);
    if (err) { Alert.alert('Não foi possível registrar o aceite', 'Tente novamente em instantes.'); return; }
    setProfile(prev => (prev ? { ...prev, terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() } : prev));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.icon}>
          <Ionicons name="shield-checkmark-outline" size={34} color={colors.primary} />
        </View>
        <Text style={styles.title}>Sua privacidade no Nutria</Text>
        <Text style={styles.text}>
          Para continuar, leia e aceite os Termos de Uso e a Política de Privacidade. Resumindo, estes são os dados que o app guarda:
        </Text>

        <View style={styles.list}>
          {DATA_INVENTORY.map(d => (
            <View key={d.title} style={styles.item}>
              <Ionicons name={d.icon} size={19} color={colors.primary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{d.title}</Text>
                <Text style={styles.itemText}>{d.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.note}>
          Você pode pedir uma cópia dos seus dados ou excluir a sua conta quando quiser, em Configurações → Privacidade e dados.
        </Text>

        <TermsCheckbox checked={checked} onToggle={() => { setChecked(c => !c); setError(''); }} error={error} />

        <TouchableOpacity style={[styles.btn, saving && { opacity: 0.6 }]} onPress={handleAccept} disabled={saving} activeOpacity={0.85} accessibilityRole="button">
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>Aceitar e continuar</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.outBtn} onPress={signOut} disabled={saving} accessibilityRole="button">
          <Text style={styles.outText}>Sair da conta</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:      { flex: 1, backgroundColor: colors.background },
  content:   { padding: SPACING.lg, paddingBottom: 40 },
  icon:      { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lightGray, marginBottom: 14 },
  title:     { fontFamily: FONTS.bold, fontSize: 20, color: colors.textStrong, textAlign: 'center', marginBottom: 10 },
  text:      { fontFamily: FONTS.regular, fontSize: 14.5, lineHeight: 21, color: colors.textStrong, marginBottom: 14 },
  list:      { gap: 12, marginBottom: 14 },
  item:      { flexDirection: 'row', gap: 10 },
  itemTitle: { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  itemText:  { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18, color: colors.textSubtitle, marginTop: 1 },
  note:      { fontFamily: FONTS.regular, fontSize: 12.5, lineHeight: 18, color: colors.textSubtitle, marginBottom: 18 },
  btn:       { alignItems: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: colors.primary, marginTop: 18 },
  btnText:   { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  outBtn:    { alignItems: 'center', paddingVertical: 14 },
  outText:   { fontFamily: FONTS.medium, fontSize: 14, color: colors.textSubtitle },
});
