// src/components/PostTypeSwitch.js
//
// Seletor "Refeição | Receita" do tipo de post, em forma de segmentos de largura igual.

import React, { useMemo } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { POST_TYPES } from '../utils/postTypes';
import { FONTS } from '../theme';

export default function PostTypeSwitch({ value, onChange, disabled, onCamera, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={[styles.wrap, onCamera && styles.wrapCamera, style]}>
      {POST_TYPES.map((t) => {
        const active = value === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            style={[styles.segment, active && styles.segmentActive]}
            onPress={() => onChange(t.key)}
            disabled={disabled}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Ionicons name={t.icon} size={16} color={active ? '#FFFFFF' : (onCamera ? '#FFFFFFCC' : colors.textSubtitle)} />
            <Text style={[styles.label, onCamera && styles.labelCamera, active && styles.labelActive]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap:          { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: colors.lightGray },
  wrapCamera:    { alignSelf: 'center', width: 230, backgroundColor: 'rgba(0,0,0,0.5)' },
  labelCamera:   { color: '#FFFFFFCC' },
  segment:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 11 },
  segmentActive: { backgroundColor: colors.primary },
  label:         { fontFamily: FONTS.medium, fontSize: 14, color: colors.textSubtitle },
  labelActive:   { fontFamily: FONTS.bold, color: '#FFFFFF' },
});
