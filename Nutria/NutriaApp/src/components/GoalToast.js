// src/components/GoalToast.js
//
// Aviso discreto no topo da tela, no estilo de uma notificação, que mostra o avanço da meta
// "Incentivar" assim que a pessoa curte, reage ou comenta num post de outra pessoa. Some sozinho;
// tocar leva à tela Metas. As outras metas já têm o modal depois de postar.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Animated, Easing, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { fetchEncouraged, getGoalType } from '../utils/weeklyGoals';
import { onInteraction } from '../utils/goalEvents';
import { navigateFromNotification } from '../navigation/navigationRef';
import { FONTS } from '../theme';
import { useNoNumbers } from '../hooks/useNoNumbers';

const GOAL = 'encourage';
const SHOW_MS = 3200;
const DONE_GREEN = '#379A51';

export default function GoalToast() {
  const { profile, session } = useUser();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const noNumbers = useNoNumbers();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const uid = session?.user?.id;
  const active = (profile?.weekly_goal ?? 'variety') === GOAL;
  const goal = getGoalType(GOAL);
  const total = goal.items.length;

  const [toast, setToast] = useState(null);          // { count, nonce }
  const slide = useRef(new Animated.Value(0)).current;
  const countRef = useRef(null);                     // quantos posts já contavam antes da interação
  const hideTimer = useRef(null);

  // Parte do que já estava contado, para só avisar quando a interação realmente avançou a meta
  useEffect(() => {
    countRef.current = null;
    if (!active || !uid) return undefined;
    let alive = true;
    fetchEncouraged(uid).then((n) => { if (alive) countRef.current = n; }).catch(() => {});
    return () => { alive = false; };
  }, [active, uid]);

  useEffect(() => {
    if (!active || !uid) return undefined;
    return onInteraction(() => {
      fetchEncouraged(uid).then((n) => {
        const prev = countRef.current;
        countRef.current = n;
        if (prev != null && n > prev && prev < total) setToast({ count: Math.min(n, total), nonce: Date.now() });
      }).catch(() => {});
    });
  }, [active, uid, total]);

  useEffect(() => {
    if (!toast) return undefined;
    clearTimeout(hideTimer.current);
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    hideTimer.current = setTimeout(() => {
      Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true })
        .start(() => setToast(null));
    }, SHOW_MS);
    return () => clearTimeout(hideTimer.current);
  }, [toast, slide]);

  if (!toast) return null;
  const done = toast.count >= total;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { top: insets.top + 8, opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) }] },
      ]}
    >
      <TouchableOpacity
        style={[styles.card, done && { backgroundColor: DONE_GREEN, borderColor: DONE_GREEN }]}
        activeOpacity={0.85}
        onPress={() => { clearTimeout(hideTimer.current); setToast(null); navigateFromNotification('MainApp', { screen: 'Goals' }); }}
        accessibilityRole="button"
        accessibilityLabel="Abrir metas da semana"
      >
        <View style={[styles.icon, done && { backgroundColor: '#FFFFFF33' }]}>
          <Ionicons name={done ? 'trophy' : 'happy'} size={18} color={done ? '#FFFFFF' : colors.primary} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.title, done && styles.onGreen]} numberOfLines={1}>
            {done ? 'Meta da semana concluída! 🎉' : 'Meta da semana · Incentivar'}
          </Text>
          <Text style={[styles.sub, done && styles.onGreenSoft]} numberOfLines={1}>
            {done ? goal.doneText : (noNumbers ? 'Mais um post incentivado' : `${toast.count} de ${total} posts incentivados`)}
          </Text>
        </View>
        <View style={styles.dots}>
          {goal.items.map((it, i) => (
            <View
              key={it.key}
              style={[styles.dot, i < toast.count ? { backgroundColor: done ? '#FFFFFF' : colors.primary } : { backgroundColor: done ? '#FFFFFF55' : colors.textSubtitle + '40' }]}
            />
          ))}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap:       { position: 'absolute', left: 12, right: 12, zIndex: 50 },
  card:       { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, elevation: 8, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  icon:       { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary + '1F' },
  body:       { flex: 1 },
  title:      { fontFamily: FONTS.bold, fontSize: 13.5, color: colors.textStrong },
  sub:        { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 1 },
  onGreen:    { color: '#FFFFFF' },
  onGreenSoft:{ color: '#FFFFFFD9' },
  dots:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot:        { width: 7, height: 7, borderRadius: 3.5 },
});
