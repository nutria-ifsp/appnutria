// src/components/WeeklyPlateGoal.js
//
// Meta da semana no perfil: "variedade no prato". Um prato dividido nas 5 fatias fixas
// (vegetais, frutas, proteína, carboidrato e gordura boa); a fatia fica colorida quando o
// grupo foi marcado em algum post da semana (segunda a domingo) e vazia enquanto não. Ao
// lado, a lista dos grupos. O ultraprocessado não entra: não conta a favor nem contra.
//
// Meta concluída: o cartão inteiro fica verde, com um selo "Concluída" em destaque (a
// comemoração animada e as conquistas ficam numa issue própria).

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import PlateIndicator from './PlateIndicator';
import { GOAL_GROUPS, weeklyProgress } from '../utils/foodGroups';
import { FONTS, SPACING } from '../theme';

const SLOTS = GOAL_GROUPS.map(g => g.key);
// Verde do cartão concluído: um pouco mais escuro que o verde dos vegetais, para o texto
// branco ter contraste e para a fatia verde do prato não se confundir com o fundo.
const DONE_GREEN = '#379A51';

// onDismiss: mostra o X que fecha o cartão (perfil). onSeeGoals: mostra o link "Ver minhas metas".
// Sem nenhum dos dois (aba Metas), o cartão aparece sem esses botões.
export default function WeeklyPlateGoal({ posts, onDismiss, onSeeGoals }) {
  const { colors } = useTheme();
  const progress = useMemo(() => weeklyProgress(posts), [posts]);
  const reached = useMemo(() => new Set(progress.reached), [progress]);
  const done = progress.done;
  const styles = useMemo(() => makeStyles(colors, done), [colors, done]);

  return (
    <View style={styles.card}>
      {onDismiss && (
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={onDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Fechar meta da semana"
        >
          <Ionicons name="close" size={18} color={done ? '#FFFFFF' : colors.textSubtitle} />
        </TouchableOpacity>
      )}

      <View style={styles.top}>
        <PlateIndicator groups={progress.reached} slots={SLOTS} size={112} />

        <View style={styles.side}>
          <Text style={styles.title}>Meta da semana</Text>

          {done ? (
            <View style={styles.badge}>
              <Ionicons name="checkmark-circle" size={16} color={DONE_GREEN} />
              <Text style={styles.badgeText}>Concluída!</Text>
            </View>
          ) : (
            <Text style={styles.count}>{progress.reached.length} de {progress.total} grupos</Text>
          )}

          <View style={styles.legend}>
            {GOAL_GROUPS.map((g) => {
              const on = reached.has(g.key);
              return (
                <View key={g.key} style={styles.legendRow}>
                  <View
                    style={[
                      styles.dot,
                      on
                        // no cartão verde, a bolinha ganha um anel branco para a cor aparecer
                        ? { backgroundColor: g.color, borderWidth: done ? 1.5 : 0, borderColor: '#FFF' }
                        : { borderColor: done ? '#FFFFFF99' : colors.textSubtitle + '88', borderWidth: 1.5 },
                    ]}
                  />
                  <Text style={[styles.legendText, on && styles.legendTextOn]} numberOfLines={1}>{g.short}</Text>
                  {on && <Ionicons name="checkmark" size={13} color={done ? '#FFF' : g.color} />}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <Text style={styles.hint}>
        {done
          ? 'Meta da semana concluída! Você variou o prato em todos os grupos.'
          : 'Variedade no prato: marque os grupos nas suas refeições ao postar.'}
      </Text>

      {onSeeGoals && (
        <TouchableOpacity style={styles.seeGoals} onPress={onSeeGoals} activeOpacity={0.7} accessibilityRole="button">
          <Text style={styles.seeGoalsText}>Ver minhas metas</Text>
          <Ionicons name="chevron-forward" size={14} color={done ? '#FFFFFF' : colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (colors, done) => StyleSheet.create({
  card:          { marginHorizontal: SPACING.md, marginBottom: SPACING.md, padding: 14, borderRadius: 14, backgroundColor: done ? DONE_GREEN : colors.lightGray },
  top:           { flexDirection: 'row', alignItems: 'center', gap: 16 },
  side:          { flex: 1 },
  title:         { fontFamily: FONTS.bold, fontSize: 14, color: done ? '#FFFFFF' : colors.textStrong },
  count:         { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, marginTop: 1 },
  badge:         { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#FFFFFF' },
  badgeText:     { fontFamily: FONTS.bold, fontSize: 13, color: DONE_GREEN },
  legend:        { marginTop: 8, gap: 3 },
  legendRow:     { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot:           { width: 10, height: 10, borderRadius: 5 },
  legendText:    { fontFamily: FONTS.regular, fontSize: 12, color: done ? '#FFFFFFCC' : colors.textSubtitle },
  legendTextOn:  { fontFamily: FONTS.medium, color: done ? '#FFFFFF' : colors.textStrong },
  closeBtn:      { position: 'absolute', top: 10, right: 10, zIndex: 1 },
  seeGoals:      { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 10, paddingVertical: 2 },
  seeGoalsText:  { fontFamily: FONTS.bold, fontSize: 13, color: done ? '#FFFFFF' : colors.primary },
  hint:          { fontFamily: done ? FONTS.bold : FONTS.regular, fontSize: done ? 13 : 12, color: done ? '#FFFFFF' : colors.textSubtitle, marginTop: 12, lineHeight: 18 },
});
