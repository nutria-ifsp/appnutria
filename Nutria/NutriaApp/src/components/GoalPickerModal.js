// src/components/GoalPickerModal.js
//
// Folha de baixo para escolher qual meta semanal acompanhar. Trocar no meio da semana não perde
// progresso: cada meta é calculada a partir dos posts e interações da semana.

import React, { useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { GOAL_TYPES } from '../utils/weeklyGoals';
import { FONTS } from '../theme';

export default function GoalPickerModal({ visible, current, onSelect, onClose }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>Escolher meta da semana</Text>
          <Text style={styles.subtitle}>Você pode trocar quando quiser: o progresso da semana é mantido.</Text>

          {GOAL_TYPES.map((g) => {
            const selected = g.key === current;
            return (
              <TouchableOpacity
                key={g.key}
                style={[styles.row, selected && styles.rowSelected]}
                onPress={() => onSelect(g.key)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View style={[styles.iconWrap, selected && styles.iconWrapSelected]}>
                  <Ionicons name={g.icon} size={22} color={selected ? '#FFFFFF' : colors.primary} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{g.title}</Text>
                  <Text style={styles.rowDesc}>{g.description}</Text>
                </View>
                {selected && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop:        { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:           { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  handle:          { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  title:           { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  subtitle:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: 2, marginBottom: 12 },
  row:             { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent', marginBottom: 6 },
  rowSelected:     { borderColor: colors.primary, backgroundColor: colors.primary + '12' },
  iconWrap:        { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary + '1A' },
  iconWrapSelected:{ backgroundColor: colors.primary },
  rowText:         { flex: 1 },
  rowTitle:        { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },
  rowDesc:         { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1, lineHeight: 17 },
});
