// src/components/MentionText.js
//
// Renderiza texto destacando "@username" como link para o perfil.
// Devolve um fragmento de <Text> aninhados, então pode ser usado dentro de um
// <Text> existente (ex.: "username legenda...") herdando fonte e cor.

import React, { useMemo, useCallback } from 'react';
import { Text } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { splitMentions } from '../utils/mentions';

export default function MentionText({ text, onProfilePress }) {
  const { colors } = useTheme();
  const parts = useMemo(() => splitMentions(text), [text]);

  const handlePress = useCallback(async (username) => {
    if (!onProfilePress) return;
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    // Username inexistente (ex.: "@fulano" que não é conta): ignora o toque
    if (data?.id) onProfilePress(data.id);
  }, [onProfilePress]);

  return (
    <>
      {parts.map((part, i) => (
        part.username ? (
          <Text
            key={i}
            style={{ color: colors.primary }}
            onPress={() => handlePress(part.username)}
          >
            {part.text}
          </Text>
        ) : part.text
      ))}
    </>
  );
}
