// src/components/ReactionPicker.js
//
// Seletor de reações que abre ao segurar o botão de curtir: uma "pílula" logo acima do
// botão, com as reações entrando com um pequeno pop, uma depois da outra.

import React, { useEffect, useMemo, useRef } from 'react';
import { Modal, Text, TouchableOpacity, Pressable, Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { REACTIONS } from '../utils/reactions';
import { FONTS } from '../theme';

const ITEM_W = 68;
const PAD = 8;
const PILL_W = REACTIONS.length * ITEM_W + PAD * 2;
const PILL_H = 74;

// anchor: { x, y } do botão na tela (measureInWindow); current: reação marcada ou null
export default function ReactionPicker({ visible, anchor, current, onPick, onClose }) {
  if (!visible || !anchor) return null;
  return <PickerContent anchor={anchor} current={current} onPick={onPick} onClose={onClose} />;
}

function PickerContent({ anchor, current, onPick, onClose }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: screenW } = useWindowDimensions();
  const pops = useRef(REACTIONS.map(() => new Animated.Value(0))).current;
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(appear, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.stagger(
        50,
        pops.map(v => Animated.timing(v, { toValue: 1, duration: 240, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true })),
      ),
    ]);
    anim.start();
    return () => anim.stop();
  }, [appear, pops]);

  const left = Math.min(Math.max(12, anchor.x - 8), screenW - PILL_W - 12);
  const top = Math.max(40, anchor.y - PILL_H - 10);

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar reações" />
      <Animated.View style={[styles.pill, { left, top, opacity: appear }]}>
        {REACTIONS.map((r, i) => {
          const selected = r.key === current;
          return (
            <TouchableOpacity
              key={r.key}
              style={[styles.item, selected && styles.itemSelected]}
              onPress={() => onPick(r.key)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={r.label}
            >
              <Animated.Text style={[styles.emoji, { transform: [{ scale: pops[i] }] }]}>{r.emoji}</Animated.Text>
              <Text style={styles.label} numberOfLines={1}>{r.label}</Text>
            </TouchableOpacity>
          );
        })}
      </Animated.View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  pill:         { position: 'absolute', width: PILL_W, height: PILL_H, flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, elevation: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  item:         { width: ITEM_W, height: PILL_H - 14, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  itemSelected: { backgroundColor: colors.primary + '22' },
  emoji:        { fontSize: 28 },
  label:        { fontFamily: FONTS.medium, fontSize: 10, color: colors.textSubtitle, marginTop: 2, paddingHorizontal: 2 },
});
