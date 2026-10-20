// src/components/RecipePlate.js
//
// Prato da receita da semana: os 5 ingredientes de destaque em volta do prato. Os que já foram
// "ganhos" (conforme a meta avança) aparecem com um pequeno pop; os que faltam ficam como "?".

import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme';

function Slot({ emoji, revealed, delay, box, colors }) {
  const pop = useRef(new Animated.Value(revealed ? 0 : 1)).current;

  useEffect(() => {
    if (!revealed) { pop.setValue(1); return undefined; }
    pop.setValue(0);
    const anim = Animated.timing(pop, {
      toValue: 1, delay, duration: 280, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [revealed, delay, pop]);

  return (
    <Animated.View
      style={[
        styles.slot,
        { width: box, height: box, borderRadius: box / 2 },
        !revealed && { backgroundColor: colors.textSubtitle + '1F' },
        { opacity: revealed ? pop : 1, transform: [{ scale: revealed ? pop : 1 }] },
      ]}
    >
      {revealed
        ? <Text style={{ fontSize: box * 0.72, lineHeight: box }}>{emoji}</Text>
        : <Text style={{ fontFamily: FONTS.bold, fontSize: box * 0.5, color: colors.textSubtitle + '99' }}>?</Text>}
    </Animated.View>
  );
}

export default function RecipePlate({ recipe, revealed, size = 150 }) {
  const { colors } = useTheme();
  const box = size * 0.27;
  const ring = size / 2 - box / 2 - size * 0.07;     // raio onde ficam os centros dos ingredientes
  const c = size / 2;

  const slots = useMemo(() => recipe.highlights.map((h, i) => {
    const a = ((-90 + i * 72) * Math.PI) / 180;
    return { ...h, left: c + ring * Math.cos(a) - box / 2, top: c + ring * Math.sin(a) - box / 2 };
  }), [recipe, c, ring, box]);

  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
      accessibilityLabel={`Prato da receita ${recipe.name}: ${revealed} de ${recipe.highlights.length} ingredientes`}
    >
      {/* aro interno do prato */}
      <View style={[styles.inner, { top: size * 0.08, left: size * 0.08, right: size * 0.08, bottom: size * 0.08, borderRadius: size, borderColor: colors.lightGray }]} />
      {slots.map((s, i) => (
        <View key={s.name} style={{ position: 'absolute', left: s.left, top: s.top }}>
          <Slot emoji={s.emoji} revealed={i < revealed} delay={i * 110} box={box} colors={colors} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot:  { alignItems: 'center', justifyContent: 'center' },
  inner: { position: 'absolute', borderWidth: 1.5 },
});
