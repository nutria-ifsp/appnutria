// src/screens/DeleteAccountScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Exclusão de conta (Configurações → Excluir conta). Confirmação em duas etapas: primeiro a pessoa vê o
// que será apagado, depois digita a senha (conferida no servidor) e a palavra EXCLUIR. Quem apaga é a
// Edge Function delete-account; no fim a sessão é encerrada e o app volta para o login.

import React, { useState, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Alert, StyleSheet,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { FONTS, SPACING, RADIUS } from '../theme';

const CONFIRM_WORD = 'EXCLUIR';

const WILL_DELETE = [
  'Seu perfil, foto e dados de saúde e alimentação',
  'Todos os seus posts, receitas e conquistas, com as fotos',
  'Seus comentários, curtidas, reações e posts salvos',
  'Seus seguidores, quem você segue e suas mensagens de grupo',
  'Seus lembretes e preferências',
];

function Bullet({ text }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.bulletRow}>
      <Ionicons name="close-circle-outline" size={18} color={colors.danger} />
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

// Limpa o que ficou guardado neste aparelho para a conta apagada
async function clearLocalData(userId) {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter(k => k.includes(userId));
    if (mine.length > 0) await AsyncStorage.multiRemove(mine);
  } catch { /* só limpeza */ }
}

export default function DeleteAccountScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [step, setStep] = useState(1);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const canDelete = password.length > 0 && typed.trim().toUpperCase() === CONFIRM_WORD && !busy;

  const handleDelete = async () => {
    if (!canDelete) return;
    setBusy(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;

      const { error } = await supabase.functions.invoke('delete-account', {
        body: { password, confirm: CONFIRM_WORD },
      });
      if (error) {
        let code = null;
        try { code = (await error.context?.json?.())?.error; } catch { /* sem corpo */ }
        if (code === 'wrong_password') {
          Alert.alert('Senha incorreta', 'Confira a senha e tente de novo.');
        } else if (code === 'last_admin') {
          Alert.alert('Você é a única administradora', 'Passe a função de administração para outra pessoa antes de excluir a conta.');
        } else {
          Alert.alert('Não foi possível excluir', 'Nada foi apagado. Tente novamente em instantes.');
        }
        return;
      }

      // Conta apagada: encerra a sessão neste aparelho e o app volta para o login
      if (userId) await clearLocalData(userId);
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      console.warn('DeleteAccountScreen:', e?.message);
      Alert.alert('Não foi possível excluir', 'Nada foi apagado. Tente novamente em instantes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} disabled={busy} hitSlop={10} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Excluir conta</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.warnIcon}>
            <Ionicons name="warning-outline" size={34} color={colors.danger} />
          </View>
          <Text style={styles.title}>Esta ação não pode ser desfeita</Text>
          <Text style={styles.text}>Ao excluir a sua conta, apagamos de verdade:</Text>
          <View style={styles.list}>
            {WILL_DELETE.map(t => <Bullet key={t} text={t} />)}
          </View>
          <Text style={styles.note}>
            Denúncias que você fez continuam guardadas para a moderação, só com o texto delas. Os grupos que você criou passam
            para outro membro; se você era a única pessoa, o grupo é apagado.
          </Text>

          {step === 1 ? (
            <TouchableOpacity style={styles.dangerBtn} onPress={() => setStep(2)} activeOpacity={0.85} accessibilityRole="button">
              <Text style={styles.dangerBtnText}>Quero excluir a minha conta</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.confirmBox}>
              <Text style={styles.label}>Sua senha</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
                placeholder="Senha"
                placeholderTextColor={colors.textSubtitle}
              />
              <Text style={styles.label}>Digite {CONFIRM_WORD} para confirmar</Text>
              <TextInput
                style={styles.input}
                value={typed}
                onChangeText={setTyped}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!busy}
                placeholder={CONFIRM_WORD}
                placeholderTextColor={colors.textSubtitle}
              />
              <TouchableOpacity
                style={[styles.dangerBtn, !canDelete && styles.dangerBtnOff]}
                onPress={handleDelete}
                disabled={!canDelete}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.dangerBtnText}>Excluir para sempre</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()} disabled={busy} accessibilityRole="button">
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  content:     { padding: SPACING.lg, paddingBottom: 40 },
  warnIcon:    { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lightGray, marginBottom: 14 },
  title:       { fontFamily: FONTS.bold, fontSize: 19, color: colors.textStrong, textAlign: 'center', marginBottom: 12 },
  text:        { fontFamily: FONTS.regular, fontSize: 14.5, color: colors.textStrong, marginBottom: 10 },
  list:        { gap: 8, marginBottom: 14 },
  bulletRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bulletText:  { flex: 1, fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20, color: colors.textStrong },
  note:        { fontFamily: FONTS.regular, fontSize: 12.5, lineHeight: 18, color: colors.textSubtitle, marginBottom: 22 },
  confirmBox:  { gap: 6 },
  label:       { fontFamily: FONTS.medium, fontSize: 13.5, color: colors.textStrong, marginTop: 8 },
  input:       { borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong, backgroundColor: colors.surface },
  dangerBtn:   { alignItems: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: colors.danger, marginTop: 16 },
  dangerBtnOff: { opacity: 0.4 },
  dangerBtnText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  cancelBtn:   { alignItems: 'center', paddingVertical: 12 },
  cancelText:  { fontFamily: FONTS.medium, fontSize: 14, color: colors.textSubtitle },
});
