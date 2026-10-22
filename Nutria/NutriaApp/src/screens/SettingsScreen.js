// src/screens/SettingsScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Tela de Configurações: Conta, Aparência (dark mode) e Sobre.

import React, { useMemo } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Switch, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Application from 'expo-application';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { useAdmin } from '../hooks/useAdmin';
import { FONTS, SPACING, RADIUS } from '../theme';

function HeaderBar({ onBack }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Configurações</Text>
      <View style={{ width: 24 }} />
    </View>
  );
}

function SectionLabel({ label }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <Text style={styles.sectionLabel}>{label}</Text>;
}

function SettingsRow({ icon, iconColor, label, labelColor, value, onPress, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.row, isLast && styles.rowLast]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={iconColor ?? colors.textStrong} />
      </View>
      <Text style={[styles.rowLabel, labelColor && { color: labelColor }]}>{label}</Text>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
      {onPress && <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />}
    </TouchableOpacity>
  );
}

function SettingsSwitchRow({ icon, label, hint, value, onValueChange, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.row, isLast && styles.rowLast]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.textStrong} />
      </View>
      <View style={styles.rowTextWrap}>
        <Text style={[styles.rowLabel, styles.rowLabelInWrap]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.lightGray, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export default function SettingsScreen({ navigation }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session, profile, updateProfile } = useUser();
  const { signOut } = useAuth();
  const { isAdmin } = useAdmin();

  // Versão (app.json) + número do build (versionCode, incrementado pelo EAS a cada
  // build). No Expo Go o nativeBuildVersion seria o do próprio Expo Go, então fica só a versão.
  const isExpoGo    = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const buildNumber = isExpoGo ? null : Application.nativeBuildVersion;
  const appVersion  = `${Constants.expoConfig?.version ?? '1.0.0'}${buildNumber ? ` (build ${buildNumber})` : ''}`;
  const userEmail   = session?.user?.email ?? null;

  // Preferências de notificação ficam em profiles.notification_prefs (jsonb).
  // Sem a coluna/valor ainda salvo, assume tudo ativado por padrão.
  const notifPrefs = profile?.notification_prefs ?? {};
  const isNotifEnabled = (key) => notifPrefs[key] ?? true;
  const toggleNotifPref = (key) => {
    updateProfile({ notification_prefs: { ...notifPrefs, [key]: !isNotifEnabled(key) } });
  };

  const handleChangePassword = () => {
    navigation.navigate('ForgotPassword', { prefillEmail: userEmail ?? '' });
  };

  const handleLogout = () => {
    Alert.alert('Sair da conta', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: async () => await signOut() },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Excluir conta',
      'A exclusão de conta ainda não está disponível no app. Entre em contato com o suporte para solicitar a remoção dos seus dados.',
      [{ text: 'Entendi', style: 'default' }]
    );
  };

  // Recursos de apoio: o app não substitui acompanhamento profissional
  const handleHelp = () => {
    Alert.alert(
      'Você não está sozinha(o)',
      'Se a relação com a comida, com o corpo ou com os números está te fazendo mal, converse com alguém de confiança e procure um profissional de saúde (médico, nutricionista ou psicólogo).\n\nO CVV oferece apoio emocional gratuito, 24 horas por dia, pelo telefone 188 ou pelo site cvv.org.br.',
      [
        { text: 'Fechar', style: 'cancel' },
        { text: 'Ligar para o 188', onPress: () => handleOpenLink('tel:188') },
        { text: 'Abrir cvv.org.br', onPress: () => handleOpenLink('https://www.cvv.org.br') },
      ]
    );
  };

  const handleOpenLink = (url) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Não foi possível abrir o link', 'Tente novamente mais tarde.');
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <HeaderBar onBack={() => navigation.goBack()} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* ── Conta ─────────────────────────────────────────────────── */}
        <SectionLabel label="CONTA" />
        <View style={styles.card}>
          <SettingsRow
            icon="person-outline"
            label="Editar perfil"
            onPress={() => navigation.navigate('EditProfile')}
          />
          <SettingsRow
            icon="flag-outline"
            label="Alterar objetivo"
            onPress={() => navigation.navigate('Goal', { editMode: true })}
          />
          <SettingsRow
            icon="calculator-outline"
            label="Atualizar meus dados"
            onPress={() => navigation.navigate('CaloricData', { editMode: true })}
          />
          <SettingsRow
            icon="restaurant-outline"
            label="Perfil alimentar"
            onPress={() => navigation.navigate('DietProfile')}
          />
          <SettingsRow
            icon="key-outline"
            label="Alterar senha"
            onPress={handleChangePassword}
            isLast
          />
        </View>

        {/* ── Aparência ─────────────────────────────────────────────── */}
        <SectionLabel label="APARÊNCIA" />
        <View style={styles.card}>
          <SettingsSwitchRow
            icon="moon-outline"
            label="Modo escuro"
            value={isDark}
            onValueChange={toggleTheme}
            isLast
          />
        </View>

        {/* ── Bem-estar ─────────────────────────────────────────────── */}
        <SectionLabel label="BEM-ESTAR" />
        <View style={styles.card}>
          <SettingsSwitchRow
            icon="leaf-outline"
            label="Modo sem números"
            hint="Esconde para você calorias, dias de sequência, contagens de curtidas, comentários e seguidores, e os números de progresso das metas. O app continua funcionando normalmente."
            value={!!profile?.no_numbers_mode}
            onValueChange={(v) => updateProfile({ no_numbers_mode: v })}
          />
          <SettingsRow
            icon="heart-circle-outline"
            label="Preciso de ajuda"
            onPress={handleHelp}
            isLast
          />
        </View>

        {/* ── Privacidade ───────────────────────────────────────────── */}
        <SectionLabel label="PRIVACIDADE" />
        <View style={styles.card}>
          <SettingsSwitchRow
            icon="eye-off-outline"
            label="Ocultar contagens"
            hint="Esconde para você os números de curtidas, comentários e seguidores em todo o app. Você continua vendo quem curtiu e quem comentou."
            value={!!profile?.hide_counts}
            onValueChange={(v) => updateProfile({ hide_counts: v })}
          />
          <SettingsSwitchRow
            icon="people-outline"
            label="Ocultar minhas contagens"
            hint="Os outros não veem os números de curtidas e comentários dos seus posts, nem os seus seguidores."
            value={!!profile?.hide_my_counts}
            onValueChange={(v) => updateProfile({ hide_my_counts: v })}
            isLast
          />
        </View>

        {/* ── Notificações ──────────────────────────────────────────── */}
        <SectionLabel label="NOTIFICAÇÕES" />
        <View style={styles.card}>
          <SettingsSwitchRow
            icon="heart-outline"
            label="Curtidas"
            value={isNotifEnabled('likes')}
            onValueChange={() => toggleNotifPref('likes')}
          />
          <SettingsSwitchRow
            icon="chatbubble-outline"
            label="Comentários"
            value={isNotifEnabled('comments')}
            onValueChange={() => toggleNotifPref('comments')}
          />
          <SettingsSwitchRow
            icon="person-add-outline"
            label="Novos seguidores"
            value={isNotifEnabled('follows')}
            onValueChange={() => toggleNotifPref('follows')}
          />
          <SettingsSwitchRow
            icon="at-outline"
            label="Menções"
            value={isNotifEnabled('mentions')}
            onValueChange={() => toggleNotifPref('mentions')}
          />
          <SettingsSwitchRow
            icon="book-outline"
            label="Receitas feitas"
            value={isNotifEnabled('recipes')}
            onValueChange={() => toggleNotifPref('recipes')}
          />
          <SettingsSwitchRow
            icon="trophy-outline"
            label="Metas"
            value={isNotifEnabled('goals')}
            onValueChange={() => toggleNotifPref('goals')}
          />
          <SettingsSwitchRow
            icon="chatbubbles-outline"
            label="Mensagens de grupo"
            value={isNotifEnabled('group_messages')}
            onValueChange={() => toggleNotifPref('group_messages')}
          />
          <SettingsSwitchRow
            icon="flame-outline"
            label="Lembrete de sequência"
            value={isNotifEnabled('streak_reminder')}
            onValueChange={() => toggleNotifPref('streak_reminder')}
          />
          <SettingsRow
            icon="alarm-outline"
            label="Lembretes de refeição"
            onPress={() => navigation.navigate('MealReminders')}
            isLast
          />
        </View>

        {/* ── Moderação (admin) ────────────────────────────────────── */}
        {isAdmin && (
          <>
            <SectionLabel label="MODERAÇÃO" />
            <View style={styles.card}>
              <SettingsRow
                icon="shield-outline"
                iconColor={colors.primary}
                label="Central de Denúncias"
                onPress={() => navigation.navigate('ReportsCenter')}
                isLast
              />
            </View>
          </>
        )}

        {/* ── Sobre ─────────────────────────────────────────────────── */}
        <SectionLabel label="SOBRE" />
        <View style={styles.card}>
          <SettingsRow icon="information-circle-outline" label="Versão do app" value={appVersion} />
          <SettingsRow
            icon="document-text-outline"
            label="Termos de uso e Política de privacidade"
            onPress={() => handleOpenLink('https://nutria-ifsp.github.io/website/doc/TC-PP-NUTRIA.pdf')}
            isLast
          />
        </View>

        {/* ── Zona de risco ─────────────────────────────────────────── */}
        <SectionLabel label="CONTA — AÇÕES" />
        <View style={styles.card}>
          <SettingsRow
            icon="log-out-outline"
            iconColor={colors.danger}
            labelColor={colors.danger}
            label="Sair da conta"
            onPress={handleLogout}
          />
          <SettingsRow
            icon="trash-outline"
            iconColor={colors.danger}
            labelColor={colors.danger}
            label="Excluir conta"
            onPress={handleDeleteAccount}
            isLast
          />
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea:      { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: SPACING.xl },

  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },

  sectionLabel: { fontFamily: FONTS.bold, fontSize: 12, color: colors.textSubtitle, letterSpacing: 0.5, marginTop: SPACING.lg, marginBottom: SPACING.xs, marginHorizontal: SPACING.md },

  card: { marginHorizontal: SPACING.md, backgroundColor: colors.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },

  row:      { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLast:  { borderBottomWidth: 0 },
  rowIcon:  { width: 24, alignItems: 'center' },
  rowLabel: { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
  rowTextWrap: { flex: 1 },
  // Dentro do contêiner em coluna o flex:1 do rótulo esticaria a linha (e o texto ficaria no topo)
  rowLabelInWrap: { flex: 0 },
  rowHint:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 2, lineHeight: 16 },
  rowValue: { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginRight: 4 },
});
