// src/screens/BlockedUsersScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Configurações → Usuários bloqueados: lista de quem a pessoa bloqueou, com a opção de desbloquear.
// Desbloquear não refaz o follow (os dois começam a se ver de novo, mas ninguém volta a seguir ninguém).

import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, FlatList, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { fetchBlockedUsers, unblockUser } from '../utils/blocks';
import { FONTS, SPACING } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');

function BlockedRow({ item, busy, onUnblock }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      <Image source={item.avatar_url ? { uri: item.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{item.full_name || `@${item.username}`}</Text>
        {!!item.full_name && <Text style={styles.handle} numberOfLines={1}>@{item.username}</Text>}
      </View>
      <TouchableOpacity style={styles.btn} onPress={() => onUnblock(item)} disabled={busy} activeOpacity={0.8} accessibilityRole="button">
        {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.btnText}>Desbloquear</Text>}
      </TouchableOpacity>
    </View>
  );
}

export default function BlockedUsersScreen({ navigation }) {
  const { colors } = useTheme();
  const { session } = useUser();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  useFocusEffect(useCallback(() => {
    let alive = true;
    fetchBlockedUsers().then(list => { if (alive) { setUsers(list); setLoading(false); } });
    return () => { alive = false; };
  }, []));

  const handleUnblock = useCallback((item) => {
    Alert.alert(
      `Desbloquear @${item.username}?`,
      'Vocês voltam a ver o conteúdo um do outro. Ninguém volta a seguir ninguém automaticamente, e a pessoa não é avisada.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desbloquear',
          onPress: async () => {
            setBusyId(item.id);
            const { ok } = await unblockUser(userId, item.id);
            setBusyId(null);
            if (ok) setUsers(prev => prev.filter(u => u.id !== item.id));
            else Alert.alert('Não foi possível desbloquear', 'Tente novamente em instantes.');
          },
        },
      ],
    );
  }, [userId]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Usuários bloqueados</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => u.id}
          renderItem={({ item }) => <BlockedRow item={item} busy={busyId === item.id} onUnblock={handleUnblock} />}
          contentContainerStyle={users.length === 0 ? styles.emptyWrap : undefined}
          ListEmptyComponent={(
            <View style={styles.empty}>
              <Ionicons name="shield-checkmark-outline" size={40} color={colors.lightGray} />
              <Text style={styles.emptyText}>Você não bloqueou ninguém.</Text>
              <Text style={styles.emptyHint}>Para bloquear, use o menu de um post ou o menu do perfil da pessoa. Ela não é avisada.</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  row:         { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  avatar:      { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.lightGray },
  name:        { fontFamily: FONTS.bold, fontSize: 14.5, color: colors.textStrong },
  handle:      { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle },
  btn:         { minWidth: 104, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.primary },
  btnText:     { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  emptyWrap:   { flexGrow: 1, justifyContent: 'center' },
  empty:       { alignItems: 'center', paddingHorizontal: 32 },
  emptyText:   { fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong, marginTop: 10 },
  emptyHint:   { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19, color: colors.textSubtitle, textAlign: 'center', marginTop: 6 },
});
