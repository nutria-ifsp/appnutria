// src/components/GoalProgressModal.js
//
// Modal logo depois de publicar um post: mostra o prato da meta da semana e, uma a uma,
// as fatias dos grupos que o post novo acabou de acrescentar ("pop" na fatia + o nome do
// grupo acende com um check), terminando com "Continue assim!". Se a meta fechou, vira
// uma comemoração em verde.

import React, { useEffect, useMemo, useRef } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import PlateIndicator, { sliceGeometry } from './PlateIndicator';
import { FONTS } from '../theme';
import { useNoNumbers } from '../hooks/useNoNumbers';

const PLATE = 150;
const DONE_GREEN = '#379A51';
const FIRST_POP = 550;   // ms até o primeiro grupo aparecer
const POP_EVERY = 350;   // ms entre o início de um grupo e o do próximo (sobrepostos)
const POP_DURATION = 260; // ms de cada pop

export default function GoalProgressModal({ data, onClose, onSeeAchievement }) {
  if (!data) return null;
  return <ModalContent key={data.nonce} data={data} onClose={onClose} onSeeAchievement={onSeeAchievement} />;
}

function ModalContent({ data, onClose, onSeeAchievement }) {
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const styles = useMemo(() => makeStyles(colors, data.done), [colors, data.done]);
  const { before, after, newKeys, done, alreadyDone, items } = data;

  const backdrop = useRef(new Animated.Value(0)).current;
  const card = useRef(new Animated.Value(0)).current;
  // Uma única linha do tempo nativa (t, em ms); cada pop é uma fatia dela. Assim todos os
  // intervalos são exatos: atrasos por grupo usavam timers do JS, que travam enquanto o
  // modal monta e deixavam o primeiro intervalo menor que os outros.
  const t = useRef(new Animated.Value(0)).current;
  const { pops, footer, trophy, total } = useMemo(() => {
    // O driver nativo não aceita `easing` no interpolate: a curva é amostrada em trechos retos.
    const seg = (start, dur, easing = Easing.linear) => {
      const N = 12;
      const inputRange = [];
      const outputRange = [];
      for (let i = 0; i <= N; i++) {
        inputRange.push(start + (dur * i) / N);
        outputRange.push(easing(i / N));
      }
      return t.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
    };
    const popEase = Easing.out(Easing.back(2.2));
    const lastAt = FIRST_POP + Math.max(0, newKeys.length - 1) * POP_EVERY;
    return {
      pops: Object.fromEntries(newKeys.map((k, i) => [k, seg(FIRST_POP + i * POP_EVERY, POP_DURATION, popEase)])),
      trophy: seg(lastAt + 150, POP_DURATION, popEase),
      footer: seg(lastAt + 200, 300),
      total: lastAt + 500,
    };
  }, [t, newKeys]);

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.spring(card, { toValue: 1, friction: 8, tension: 140, useNativeDriver: true }),
      Animated.timing(t, { toValue: total, duration: total, easing: Easing.linear, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [backdrop, card, t, total]);

  const title = done
    ? (alreadyDone ? 'Meta da semana já concluída' : 'Meta da semana concluída! 🎉')
    : 'Seu progresso na meta';
  const footerText = done ? `Parabéns! ${data.doneText}` : 'Continue assim!';

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
        <Animated.View style={[styles.card, { opacity: card, transform: [{ scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
          {done && !alreadyDone && (
            <Animated.View style={{ opacity: trophy, transform: [{ scale: trophy }], marginBottom: 6 }}>
              <Ionicons name="trophy" size={34} color="#FFD54A" />
            </Animated.View>
          )}
          <Text style={styles.title}>{title}</Text>
          {!noNumbers && <Text style={styles.count}>{after.length} de {items.length} {data.unit}</Text>}

          <View style={styles.body}>
            <View style={{ width: PLATE, height: PLATE }}>
              <PlateIndicator groups={before} slots={items} size={PLATE} />
              {newKeys.map((k) => {
                const idx = items.findIndex(i => i.key === k);
                const { d, gap } = sliceGeometry(PLATE, items.length, idx);
                const p = pops[k];
                return (
                  <Animated.View
                    key={k}
                    pointerEvents="none"
                    style={[StyleSheet.absoluteFill, { opacity: p.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: p }] }]}
                  >
                    <Svg width={PLATE} height={PLATE} viewBox={`0 0 ${PLATE} ${PLATE}`}>
                      <Path d={d} fill={items[idx].color} stroke={colors.surface} strokeWidth={gap} strokeLinejoin="round" />
                    </Svg>
                  </Animated.View>
                );
              })}
            </View>

            <View style={styles.legend}>
              {items.map((g) => {
                const wasOn = before.includes(g.key);
                const p = pops[g.key];
                return (
                  <View key={g.key} style={styles.legendRow}>
                    <View style={[styles.dot, { borderColor: wasOn ? g.color : colors.textSubtitle + '88', backgroundColor: wasOn ? g.color : 'transparent' }]}>
                      {p && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: g.color, opacity: p }]} />}
                    </View>
                    <View style={styles.nameBox}>
                      <Text style={[styles.name, wasOn && styles.nameOn]} numberOfLines={1}>{g.label}</Text>
                      {p && <Animated.Text style={[styles.name, styles.nameOn, styles.nameOver, { opacity: p }]} numberOfLines={1}>{g.label}</Animated.Text>}
                    </View>
                    <View style={styles.checkBox}>
                      {wasOn && <Ionicons name="checkmark" size={15} color={g.color} />}
                      {p && (
                        <Animated.View style={{ opacity: p, transform: [{ scale: p }] }}>
                          <Ionicons name="checkmark-circle" size={17} color={g.color} />
                        </Animated.View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {newKeys.length === 0 && !!data.noneText && <Text style={styles.none}>{data.noneText}</Text>}

          <Animated.Text style={[styles.footer, { opacity: footer, transform: [{ translateY: footer.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
            {footerText}
          </Animated.Text>

          <TouchableOpacity style={styles.button} onPress={onClose} activeOpacity={0.8} accessibilityRole="button">
            <Text style={styles.buttonText}>Continuar</Text>
          </TouchableOpacity>
          {done && !alreadyDone && onSeeAchievement && (
            <TouchableOpacity style={styles.achievementLink} onPress={onSeeAchievement} activeOpacity={0.7} accessibilityRole="button">
              <Text style={styles.achievementLinkText}>Ver minha conquista</Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const makeStyles = (colors, done) => StyleSheet.create({
  backdrop:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card:       { width: '100%', maxWidth: 380, borderRadius: 20, padding: 22, alignItems: 'center', backgroundColor: colors.surface },
  title:      { fontFamily: FONTS.bold, fontSize: 18, color: done ? DONE_GREEN : colors.textStrong, textAlign: 'center' },
  count:      { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, marginTop: 2 },
  body:       { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 18 },
  legend:     { gap: 7 },
  legendRow:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot:        { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, overflow: 'hidden' },
  nameBox:    { minWidth: 76 },
  name:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle },
  nameOn:     { fontFamily: FONTS.medium, color: colors.textStrong },
  nameOver:   { position: 'absolute', left: 0, top: 0 },
  checkBox:   { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  none:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: 14 },
  footer:     { fontFamily: FONTS.bold, fontSize: 16, color: done ? DONE_GREEN : colors.primary, marginTop: 18, textAlign: 'center' },
  button:     { marginTop: 18, alignSelf: 'stretch', alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: done ? DONE_GREEN : colors.primary },
  achievementLink:     { marginTop: 10, paddingVertical: 6 },
  achievementLinkText: { fontFamily: FONTS.bold, fontSize: 14, color: DONE_GREEN },
  buttonText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
});
