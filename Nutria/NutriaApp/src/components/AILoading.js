// src/components/AILoading.js
//
// Tela de carregamento para quando a IA está trabalhando (análise de refeição, recálculo,
// despensa, sugestões). Mostra um ícone pulsando e MENSAGENS PEQUENAS QUE FICAM TROCANDO
// — assim a pessoa sabe que algo está acontecendo e que o app não travou.
//
// Uso:
//   <AILoading variant="meal" />
//   <AILoading variant="suggestions" progress={{ done: 2, total: 5 }} />
//
// variant: 'meal' | 'recalc' | 'pantryPhoto' | 'pantryText' | 'suggestions' | 'generic'
// progress (opcional): { done, total } — mostra uma barra e "2 de 5 prontas".

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { FONTS, SPACING, RADIUS } from '../theme';

const MESSAGES = {
  meal: [
    'Olhando seu prato com atenção…',
    'Identificando os alimentos…',
    'Estimando as porções…',
    'Calculando calorias e macros…',
    'Quase pronto, só mais um instante…',
  ],
  recalc: [
    'Lendo o que você corrigiu…',
    'Recalculando os valores…',
    'Conferindo as porções…',
  ],
  pantryPhoto: [
    'Olhando a sua despensa…',
    'Identificando os alimentos…',
    'Organizando por categorias…',
    'Estimando as validades…',
  ],
  pantryText: [
    'Lendo a sua lista…',
    'Separando os alimentos…',
    'Organizando por categorias…',
  ],
  suggestions: [
    'Pensando no seu objetivo…',
    'Escolhendo ingredientes simples e baratos…',
    'Montando receitas para você…',
    'Respeitando suas restrições alimentares…',
    'Ajustando ao que você tem em casa…',
  ],
  generic: [
    'Trabalhando nisso…',
    'Só mais um instante…',
  ],
};

const ROTATE_EVERY_MS = 2600;

export default function AILoading({ variant = 'generic', progress, style }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);

  const messages = MESSAGES[variant] ?? MESSAGES.generic;
  const [index, setIndex] = useState(0);

  const fade = useRef(new Animated.Value(1)).current;   // opacidade da mensagem (troca suave)
  const pulse = useRef(new Animated.Value(0)).current;  // pulsar do ícone

  // Pulsar contínuo do ícone
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // Troca de mensagem a cada ~2,6 s, com um fade de saída e de entrada
  useEffect(() => {
    if (messages.length < 2) return undefined;
    const timer = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => {
        setIndex((i) => (i + 1) % messages.length);
        Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }).start();
      });
    }, ROTATE_EVERY_MS);
    return () => clearInterval(timer);
  }, [messages.length, fade]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] });

  const pct = progress?.total ? Math.min(progress.done / progress.total, 1) * 100 : null;

  return (
    <View style={[styles.box, style]} accessibilityRole="progressbar" accessibilityLabel="A IA está trabalhando">
      <View style={styles.iconStage}>
        <Animated.View style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
        <Animated.View style={[styles.iconCircle, { transform: [{ scale }] }]}>
          <Ionicons name="sparkles" size={30} color={P.onMain} />
        </Animated.View>
      </View>

      <Animated.Text style={[styles.message, { opacity: fade }]}>{messages[index]}</Animated.Text>
      <Text style={styles.hint}>Isso pode levar alguns segundos. Pode deixar o app aberto.</Text>

      {pct != null && (
        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${pct}%` }]} />
          </View>
          <Text style={styles.progressText}>{progress.done} de {progress.total} prontas</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  box:           { alignItems: 'center', paddingVertical: SPACING.lg, paddingHorizontal: SPACING.md, borderRadius: RADIUS.lg, backgroundColor: P.soft, borderWidth: 1, borderColor: P.border },
  iconStage:     { width: 86, height: 86, alignItems: 'center', justifyContent: 'center' },
  ring:          { position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: P.main },
  iconCircle:    { width: 64, height: 64, borderRadius: 32, backgroundColor: P.main, alignItems: 'center', justifyContent: 'center' },
  message:       { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, textAlign: 'center', marginTop: SPACING.sm, minHeight: 22 },
  hint:          { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, textAlign: 'center', marginTop: 6 },
  progressWrap:  { alignSelf: 'stretch', marginTop: SPACING.md },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: P.border, overflow: 'hidden' },
  progressFill:  { height: 6, borderRadius: 3, backgroundColor: P.main },
  progressText:  { fontFamily: FONTS.medium, fontSize: 12, color: P.mid, textAlign: 'center', marginTop: 6 },
});
