// src/components/MentionText.js
//
// Renderiza texto destacando "@username" (abre o perfil) e "#hashtag" (abre a
// página de posts da hashtag). Devolve um fragmento de <Text> aninhados, então
// pode ser usado dentro de um <Text> existente (ex.: "username legenda...")
// herdando fonte e cor.

import React, { useMemo, useCallback } from 'react';
import { Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { splitRichText } from '../utils/mentions';

export default function MentionText({ text, onProfilePress }) {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const parts = useMemo(() => splitRichText(text), [text]);

  const handleMentionPress = useCallback(async (username) => {
    if (!onProfilePress) return;
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    // Username inexistente (ex.: "@fulano" que não é conta): ignora o toque
    if (data?.id) onProfilePress(data.id);
  }, [onProfilePress]);

  // push (e não navigate): se já houver uma FilteredPosts na pilha, navigate voltaria
  // para ela em vez de abrir a nova hashtag.
  const handleHashtagPress = useCallback((tag) => {
    navigation.push('FilteredPosts', { tag });
  }, [navigation]);

  return (
    <>
      {parts.map((part, i) => {
        if (part.username) {
          return (
            <Text key={i} style={{ color: colors.primary }} onPress={() => handleMentionPress(part.username)}>
              {part.text}
            </Text>
          );
        }
        if (part.tag) {
          return (
            <Text key={i} style={{ color: colors.primary }} onPress={() => handleHashtagPress(part.tag)}>
              {part.text}
            </Text>
          );
        }
        return part.text;
      })}
    </>
  );
}
