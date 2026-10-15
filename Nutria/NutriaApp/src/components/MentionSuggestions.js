// src/components/MentionSuggestions.js
//
// Autocomplete de menção: enquanto o texto termina em "@parcial", busca
// usuários cujo username começa com o parcial e mostra uma lista tocável.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { getActiveMention } from '../utils/mentions';
import { FONTS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const MAX_SUGGESTIONS = 5;

// Escapa curingas do LIKE ("_" e "%") — "_" é válido em username
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Sugestões para o "@parcial" no fim do texto; [] se não há menção em andamento
export function useMentionSuggestions(text) {
  const query = getActiveMention(text);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    if (!query) { setUsers([]); return; }
    let alive = true;
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username, avatar_url')
        .ilike('username', `${escapeLike(query)}%`)
        .order('username')
        .limit(MAX_SUGGESTIONS);
      if (alive) setUsers(data ?? []);
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  return query ? users : [];
}

export default function MentionSuggestions({ users, onSelect }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!users || users.length === 0) return null;

  return (
    <View style={styles.box}>
      {users.map((u, i) => (
        <TouchableOpacity
          key={u.id}
          style={[styles.row, i < users.length - 1 && styles.rowDivider]}
          onPress={() => onSelect(u.username)}
          activeOpacity={0.7}
        >
          <Image source={u.avatar_url ? { uri: u.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
          <Text style={styles.username}>@{u.username}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  box:        { backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginTop: 6, marginBottom: 4 },
  row:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  avatar:     { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.lightGray },
  username:   { fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
});
