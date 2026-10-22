// src/components/WeeklyPlateGoal.js
//
// Meta da semana no perfil. Um prato dividido em fatias fixas, uma por passo da meta escolhida
// (grupos alimentares, dias postados, refeições do dia ou posts incentivados); a fatia fica
// colorida quando o passo foi cumprido na semana (segunda a domingo) e vazia enquanto não. Ao
// lado, a lista dos passos.
//
// Meta concluída: o cartão inteiro fica verde, com um selo "Concluída" em destaque.

import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import PlateIndicator from './PlateIndicator';
import { goalProgress } from '../utils/weeklyGoals';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { FONTS, SPACING } from '../theme';

// Verde do cartão concluído: um pouco mais escuro que o verde dos vegetais, para o texto
// branco ter contraste e para a fatia verde do prato não se confundir com o fundo.
const DONE_GREEN = '#379A51';

// onDismiss: mostra o X que fecha o cartão (perfil). onSeeGoals: mostra o link "Ver minhas metas".
// onChange: mostra "Trocar meta" (aba Metas). Sem nenhum dos três, o cartão aparece sem botões.
export default function WeeklyPlateGoal({ goalKey, posts, encouraged, onDismiss, onSeeGoals, onChange }) {
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const progress = useMemo(() => goalProgress(goalKey, { posts, encouraged }), [goalKey, posts, encouraged]);
  const { goal } = progress;
  const slots = goal.items;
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
        <PlateIndicator groups={progress.reached} slots={slots} size={112} />

        <View style={styles.side}>
          <Text style={styles.title}>Meta da semana</Text>
          <Text style={styles.goalName} numberOfLines={1}>{goal.title}</Text>

          {done ? (
            <View style={styles.badge}>
              <Ionicons name="checkmark-circle" size={16} color={DONE_GREEN} />
              <Text style={styles.badgeText}>Concluída!</Text>
            </View>
          ) : noNumbers ? null : (
            <Text style={styles.count}>{progress.reached.length} de {progress.total} {goal.unit}</Text>
          )}

          {/* Muitos passos iguais ("1º dia"...) ficariam repetitivos: a lista só aparece nas metas com nomes */}
          {goal.key === 'variety' || goal.key === 'full_day' ? (
            <View style={styles.legend}>
              {slots.map((g) => {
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
                    <Text style={[styles.legendText, on && styles.legendTextOn]} numberOfLines={1}>{g.label}</Text>
                    {on && <Ionicons name="checkmark" size={13} color={done ? '#FFF' : g.color} />}
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={styles.description}>{goal.description}</Text>
          )}
        </View>
      </View>

      {/* Concluída: o selo "Concluída!" já diz tudo, sem repetir o texto */}
      {!done && <Text style={styles.hint}>{goal.hint}</Text>}

      {(onSeeGoals || onChange) && (
        <View style={styles.actions}>
          {onChange && (
            <TouchableOpacity style={styles.actionBtn} onPress={onChange} activeOpacity={0.7} accessibilityRole="button">
              <Ionicons name="swap-horizontal" size={15} color={done ? '#FFFFFF' : colors.primary} />
              <Text style={styles.actionText}>Trocar meta</Text>
            </TouchableOpacity>
          )}
          {onSeeGoals && (
            <TouchableOpacity style={styles.actionBtn} onPress={onSeeGoals} activeOpacity={0.7} accessibilityRole="button">
              <Text style={styles.actionText}>Ver minhas metas</Text>
              <Ionicons name="chevron-forward" size={14} color={done ? '#FFFFFF' : colors.primary} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors, done) => StyleSheet.create({
  card:          { marginHorizontal: SPACING.md, marginBottom: SPACING.md, padding: 14, borderRadius: 14, backgroundColor: done ? DONE_GREEN : colors.lightGray },
  top:           { flexDirection: 'row', alignItems: 'center', gap: 16 },
  side:          { flex: 1 },
  title:         { fontFamily: FONTS.bold, fontSize: 14, color: done ? '#FFFFFF' : colors.textStrong },
  goalName:      { fontFamily: FONTS.medium, fontSize: 12, color: done ? '#FFFFFFCC' : colors.textSubtitle, marginTop: 1 },
  count:         { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, marginTop: 4 },
  badge:         { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#FFFFFF' },
  badgeText:     { fontFamily: FONTS.bold, fontSize: 13, color: DONE_GREEN },
  legend:        { marginTop: 8, gap: 3 },
  legendRow:     { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot:           { width: 10, height: 10, borderRadius: 5 },
  legendText:    { fontFamily: FONTS.regular, fontSize: 12, color: done ? '#FFFFFFCC' : colors.textSubtitle },
  legendTextOn:  { fontFamily: FONTS.medium, color: done ? '#FFFFFF' : colors.textStrong },
  description:   { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: done ? '#FFFFFFCC' : colors.textSubtitle, marginTop: 8 },
  closeBtn:      { position: 'absolute', top: 10, right: 10, zIndex: 1 },
  actions:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  actionBtn:     { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  actionText:    { fontFamily: FONTS.bold, fontSize: 13, color: done ? '#FFFFFF' : colors.primary },
  hint:          { fontFamily: done ? FONTS.bold : FONTS.regular, fontSize: done ? 13 : 12, color: done ? '#FFFFFF' : colors.textSubtitle, marginTop: 12, lineHeight: 18 },
});
