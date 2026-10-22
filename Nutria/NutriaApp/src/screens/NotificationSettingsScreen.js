// src/screens/NotificationSettingsScreen.js
//
// Configurações → Notificações: o que a pessoa quer receber. As preferências ficam em
// profiles.notification_prefs (jsonb); sem valor salvo, tudo vem ligado por padrão.

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { SettingsRow, SettingsSwitchRow, makeCardStyle } from '../components/SettingsParts';
import { FONTS, SPACING } from '../theme';

export default function NotificationSettingsScreen({ navigation }) {
  const { colors } = useTheme();
  const { profile, updateProfile } = useUser();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const notifPrefs = profile?.notification_prefs ?? {};
  const isNotifEnabled = (key) => notifPrefs[key] ?? true;
  const toggleNotifPref = (key) => {
    updateProfile({ notification_prefs: { ...notifPrefs, [key]: !isNotifEnabled(key) } });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notificações</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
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
            icon="heart-circle-outline"
            label="Torcidas"
            value={isNotifEnabled('cheers')}
            onValueChange={() => toggleNotifPref('cheers')}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safeArea:      { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingTop: SPACING.md, paddingBottom: SPACING.xl },
  header:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle:   { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  card:          makeCardStyle(colors),
});
