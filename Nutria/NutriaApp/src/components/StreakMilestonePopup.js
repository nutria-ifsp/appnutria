// src/components/StreakMilestonePopup.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro desta função.
//
// Popup de comemoração quando a ofensiva chega a um marco (3, 7, 30 ou 100 dias).

import React, { useEffect, useRef, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getMilestone } from '../utils/streaks';
import { GOLD } from '../utils/achievements';
import { FONTS } from '../theme';

export default function StreakMilestonePopup({ milestone, onDismiss }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const scale = useRef(new Animated.Value(0.7)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const info = getMilestone(milestone);

  useEffect(() => {
    if (!info) return;
    scale.setValue(0.7);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, tension: 70, friction: 7, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [milestone, info, scale, opacity]);

  if (!info) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.card, { opacity, transform: [{ scale }] }]}>
          <View style={styles.badge}>
            <Text style={styles.emoji}>{info.emoji}</Text>
          </View>
          <Text style={styles.kicker}>Nova conquista</Text>
          <Text style={styles.title}>{info.name}</Text>
          <Text style={styles.message}>Você chegou a {info.days} dias de ofensiva. Continue no seu ritmo!</Text>
          <TouchableOpacity style={styles.btn} onPress={onDismiss} activeOpacity={0.85} accessibilityRole="button">
            <Text style={styles.btnText}>Continuar</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 36 },
  card:     { width: '100%', alignItems: 'center', paddingHorizontal: 28, paddingTop: 30, paddingBottom: 26, borderRadius: 24, backgroundColor: colors.surface },
  badge:    { width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: GOLD, backgroundColor: '#FFF6E0', marginBottom: 16 },
  emoji:    { fontSize: 52 },
  kicker:   { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  title:    { fontFamily: FONTS.bold, fontSize: 22, color: colors.textStrong, marginTop: 2, textAlign: 'center' },
  message:  { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 21, color: colors.textSubtitle, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  btn:      { alignItems: 'center', minWidth: 200, paddingVertical: 14, paddingHorizontal: 28, borderRadius: 14, backgroundColor: colors.primary },
  btnText:  { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
});
