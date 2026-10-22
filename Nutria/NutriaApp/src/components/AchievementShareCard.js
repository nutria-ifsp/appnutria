// src/components/AchievementShareCard.js
//
// Cartão da conquista, desenhado com cores fixas (igual no modo escuro) para virar imagem ao
// compartilhar. O pai captura este View com react-native-view-shot.

import React, { forwardRef } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import AchievementBadge from './AchievementBadge';
import { achievementFor, weekLabel } from '../utils/achievements';
import { FONTS } from '../theme';

const LOGO = require('../../assets/images/logo.png');

const AchievementShareCard = forwardRef(function AchievementShareCard({ result, username, variant }, ref) {
  const a = achievementFor(result.goal);
  return (
    <View ref={ref} collapsable={false} style={[styles.card, variant === 'post' && styles.cardPost]}>
      <Image source={LOGO} style={[styles.logo, variant === 'post' && styles.logoPost]} resizeMode="contain" />
      <AchievementBadge result={result} size={variant === 'post' ? 96 : 120} />
      <Text style={styles.kicker}>Nova conquista</Text>
      <Text style={styles.title}>{a.name}</Text>
      <Text style={styles.text}>{username ? `@${username} ` : ''}{a.text}</Text>
      <Text style={styles.week}>{weekLabel(result.week_start)}</Text>
    </View>
  );
});

export default AchievementShareCard;

const styles = StyleSheet.create({
  card:   { width: 300, alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22, borderRadius: 24, backgroundColor: '#FFFFFF' },
  cardPost: { width: 360, height: 332, justifyContent: 'center', borderRadius: 0, backgroundColor: '#FFF9EC' },
  logoPost: { marginBottom: 10 },
  logo:   { width: 90, height: 28, marginBottom: 18 },
  kicker: { fontFamily: FONTS.medium, fontSize: 13, color: '#8A8A8A', marginTop: 16 },
  title:  { fontFamily: FONTS.bold, fontSize: 24, color: '#1E1E1E', marginTop: 2, textAlign: 'center' },
  text:   { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20, color: '#555555', marginTop: 8, textAlign: 'center' },
  week:   { fontFamily: FONTS.medium, fontSize: 12.5, color: '#D9A441', marginTop: 14 },
});
