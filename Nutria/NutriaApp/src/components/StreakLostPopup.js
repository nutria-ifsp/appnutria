// src/components/StreakLostPopup.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro desta função.
//
// Popup visual de streak perdida.
// Design: badge grande centralizado, mensagem limpa, botão centralizado.

import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Modal, View, Text, TouchableOpacity,
  StyleSheet, Animated, Image,
} from 'react-native';
import { FONTS } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { cheerText } from '../utils/cheers';

const STREAK_BADGE_GRAY = require('../../assets/images/streak-badge-gray.png');
const STREAK_BADGE = require('../../assets/images/streak-badge.png');

// kind: 'lost' (sequência perdida) ou 'freeze' (um congelamento salvou a sequência)
export default function StreakLostPopup({ visible, onDismiss, kind = 'lost', freezesLeft = 0, cheers = [] }) {
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const freeze = kind === 'freeze';
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const scaleAnim   = useRef(new Animated.Value(0.75)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  const animateOut = (done) => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0.96,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setMounted(false);
      done?.();
    });
  };

  useEffect(() => {
    if (visible) {
      setMounted(true);
      scaleAnim.setValue(0.75);
      opacityAnim.setValue(0);
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1, tension: 70, friction: 8, useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1, duration: 220, useNativeDriver: true,
        }),
      ]).start();
    } else if (mounted) {
      animateOut();
    }
  }, [visible]);

  const handleDismiss = () => animateOut(onDismiss);

  if (!mounted) return null;

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={handleDismiss}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={handleDismiss}>
        <Animated.View
          style={[styles.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}
        >
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>

            {/* Badge cinza grande e centralizado */}
            <View style={styles.badgeContainer}>
              <Image source={freeze ? STREAK_BADGE : STREAK_BADGE_GRAY} style={[styles.badgeImg, freeze && { opacity: 1 }]} resizeMode="contain" />
              {freeze ? <Text style={styles.badgeSnow}>❄️</Text> : <Text style={styles.badgeZero}>0</Text>}
            </View>

            <Text style={styles.title}>{freeze ? 'Congelamento usado ❄️' : 'Sequência perdida'}</Text>
            <Text style={styles.message}>
              {freeze
                ? `Você ficou um dia sem postar, mas um congelamento protegeu a sua sequência.${noNumbers ? '' : ` Restam ${freezesLeft} ${freezesLeft === 1 ? 'congelamento' : 'congelamentos'}.`}`
                : 'Volte hoje para começar uma nova sequência!'}
            </Text>

            {!freeze && cheers.length > 0 && (
              <View style={styles.cheerBox}>
                <Text style={styles.cheerTitle}>Quem torceu por você 💚</Text>
                {cheers.slice(0, 3).map(c => (
                  <Text key={c.id} style={styles.cheerLine} numberOfLines={1}>
                    @{c.sender?.username ?? 'alguém'}: {cheerText(c.message)}
                  </Text>
                ))}
              </View>
            )}

            <TouchableOpacity style={styles.btn} onPress={handleDismiss} activeOpacity={0.85}>
              <Text style={styles.btnText}>{freeze ? 'Continuar' : 'Começar de novo hoje'}</Text>
            </TouchableOpacity>

          </TouchableOpacity>
        </Animated.View>
      </TouchableOpacity>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 36,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 28,
    alignItems: 'center',
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 12,
  },

  // Badge grande e centralizado
  badgeContainer: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  badgeImg: {
    position: 'absolute',
    width: 110,
    height: 110,
    opacity: 0.55,
  },
  badgeZero: {
    fontFamily: FONTS.bold,
    fontSize: 38,
    color: '#BBBBBB',
    marginTop: -5,
    marginLeft: 4,
  },

  badgeSnow: { fontSize: 38, marginTop: -5 },
  cheerBox:   { alignSelf: 'stretch', padding: 12, borderRadius: 14, backgroundColor: colors.lightGray, marginBottom: 20 },
  cheerTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: colors.textStrong, marginBottom: 4 },
  cheerLine:  { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19, color: colors.textSubtitle },

  title: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: colors.textStrong,
    marginBottom: 10,
    textAlign: 'center',
  },
  message: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: colors.textSubtitle,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },

  // Botão centralizado e largo
  btn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
    alignSelf: 'center',
    minWidth: 200,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#FFF',
  },
});
