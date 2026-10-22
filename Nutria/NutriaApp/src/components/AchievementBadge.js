// src/components/AchievementBadge.js
//
// Selo redondo de uma conquista (emoji dentro de um círculo dourado). Sem `result`, mostra o
// espaço vazio (tracejado) de uma conquista que ainda não veio.

import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { achievementFor, GOLD } from '../utils/achievements';

export default function AchievementBadge({ result, size = 64 }) {
  const { colors } = useTheme();
  const a = result ? achievementFor(result.goal) : null;
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        borderWidth: Math.max(2, size / 20),
        borderColor: a ? GOLD : colors.lightGray,
        borderStyle: a ? 'solid' : 'dashed',
        backgroundColor: a ? '#FFF6E0' : 'transparent',
      }}
    >
      {a && <Text style={{ fontSize: size * 0.46 }}>{a.emoji}</Text>}
    </View>
  );
}
