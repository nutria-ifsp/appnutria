// src/components/MentionSuggestions.js
//
// Autocomplete enquanto o texto termina em "@parcial" ou "#parcial":
//   @  → usuários cujo username começa com o parcial
//   #  → hashtags existentes que começam com o parcial, com a contagem de posts
//        (com "#" sozinho, mostra as mais usadas)
// Os itens são { type: 'user', id, username, avatar_url } ou { type: 'tag', tag, count }.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { getActiveToken } from '../utils/mentions';
import { FONTS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const MAX_SUGGESTIONS = 5;

// Escapa curingas do LIKE ("_" e "%") — "_" é válido em username
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Sugestões para o "@parcial" / "#parcial" no fim do texto; [] se não há nada em andamento
export function useMentionSuggestions(text) {
  const token = getActiveToken(text);
  const kind  = token?.type ?? null;
  const query = token?.query ?? null;
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!kind || (kind === 'mention' && !query)) { setItems([]); return; }
    let alive = true;
    const timer = setTimeout(async () => {
      if (kind === 'mention') {
        const { data } = await supabase
          .from('profiles')
          .select('id, username, avatar_url')
          .ilike('username', `${escapeLike(query)}%`)
          .order('username')
          .limit(MAX_SUGGESTIONS);
        if (alive) setItems((data ?? []).map(u => ({ type: 'user', ...u })));
      } else {
        const { data } = await supabase.rpc('search_hashtags', { prefix: query, max_results: MAX_SUGGESTIONS });
        if (alive) setItems((data ?? []).map(h => ({ type: 'tag', tag: h.tag, count: Number(h.post_count) })));
      }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [kind, query]);

  // Descarta itens de uma busca anterior de outro tipo (ex.: trocou de @ para #)
  const wanted = kind === 'mention' ? 'user' : 'tag';
  return kind ? items.filter(i => i.type === wanted) : [];
}

export default function MentionSuggestions({ items, onSelect }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!items || items.length === 0) return null;

  return (
    <View style={styles.box}>
      {items.map((item, i) => (
        <TouchableOpacity
          key={item.type === 'tag' ? `t:${item.tag}` : `u:${item.id}`}
          style={[styles.row, i < items.length - 1 && styles.rowDivider]}
          onPress={() => onSelect(item)}
          activeOpacity={0.7}
        >
          {item.type === 'tag' ? (
            <>
              <View style={styles.tagIcon}>
                <Ionicons name="pricetag-outline" size={15} color={colors.primary} />
              </View>
              <Text style={styles.name}>#{item.tag}</Text>
              <Text style={styles.count}>{item.count} {item.count === 1 ? 'post' : 'posts'}</Text>
            </>
          ) : (
            <>
              <Image source={item.avatar_url ? { uri: item.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
              <Text style={styles.name}>@{item.username}</Text>
            </>
          )}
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
  tagIcon:    { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.lightGray, alignItems: 'center', justifyContent: 'center' },
  name:       { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong },
  count:      { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },
});
