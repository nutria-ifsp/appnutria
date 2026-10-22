// src/components/StreakPanel.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Painel da ofensiva (aba "Progresso" do perfil): números (atual, recorde, congelamentos), calendário
// do mês com os dias postados e os dias salvos por congelamento, e os marcos de 3, 7, 30 e 100 dias.
// Os dias vêm da tabela streak_days (migration 0023). No "Modo sem números", os números somem.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { useNoNumbers } from '../hooks/useNoNumbers';
import CollapsibleSection from './CollapsibleSection';
import { supabase } from '../../supabase';
import {
  MILESTONES, MAX_FREEZES, MONTH_NAMES, WEEKDAY_INITIALS, monthCells, toDayStr,
} from '../utils/streaks';
import { GOLD } from '../utils/achievements';
import { fetchReceivedCheers, cheerText } from '../utils/cheers';
import { FONTS, SPACING } from '../theme';

const FREEZE_BLUE = '#8CCBF5';

function Stat({ label, value, icon, color }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.stat}>
      <View style={styles.statTop}>
        <Ionicons name={icon} size={16} color={color} />
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function DayCell({ cell, kind, isToday, isFuture }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!cell) return <View style={styles.cell} />;
  const post = kind === 'post';
  const freeze = kind === 'freeze';
  return (
    <View style={styles.cell}>
      <View
        // key: o círculo é refeito quando o tipo do dia chega (o raio da borda se perdia ao pintar o fundo depois)
        key={kind ?? 'none'}
        style={[
          styles.dayCircle,
          post && { backgroundColor: colors.primary },
          freeze && { backgroundColor: FREEZE_BLUE },
          isToday && { borderColor: colors.primary },
        ]}
        accessibilityLabel={`${cell.day}${post ? ', refeição postada' : freeze ? ', congelamento' : ''}${isToday ? ', hoje' : ''}`}
      >
        {freeze
          ? <Ionicons name="snow" size={16} color="#FFFFFF" />
          : <Text style={[styles.dayText, post && { color: '#FFFFFF', fontFamily: FONTS.bold }, isFuture && { opacity: 0.35 }]}>{cell.day}</Text>}
      </View>
    </View>
  );
}

function MilestoneRow({ milestone, achievedAt, streak, noNumbers }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const done = !!achievedAt;
  const remaining = Math.max(0, milestone.days - streak);
  return (
    <View style={styles.milestone}>
      <View style={[styles.milestoneBadge, done ? styles.milestoneBadgeOn : styles.milestoneBadgeOff]}>
        {done
          ? <Text style={styles.milestoneEmoji}>{milestone.emoji}</Text>
          : <Ionicons name="lock-closed-outline" size={20} color={colors.textSubtitle} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.milestoneName, !done && { color: colors.textSubtitle }]}>{milestone.name}</Text>
        <Text style={styles.milestoneSub}>
          {done
            ? `Conquistada em ${new Date(achievedAt).toLocaleDateString('pt-BR')}`
            : noNumbers ? 'Continue postando, no seu ritmo' : `${milestone.days} dias seguidos${streak > 0 ? ` · faltam ${remaining}` : ''}`}
        </Text>
      </View>
      {done && <Ionicons name="checkmark-circle" size={20} color={GOLD} />}
    </View>
  );
}

export default function StreakPanel() {
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;
  const streak = profile?.streak ?? 0;

  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [days, setDays] = useState({});               // 'YYYY-MM-DD' → 'post' | 'freeze'
  const [stats, setStats] = useState({ longest: profile?.longest_streak ?? 0, freezes: profile?.streak_freezes ?? 0 });
  const [achieved, setAchieved] = useState({});       // dias do marco → achieved_at
  const [cheers, setCheers] = useState([]);           // torcidas recebidas nos últimos dias

  // Recorde, congelamentos e marcos
  useEffect(() => {
    if (!userId) return;
    (async () => {
      const [p, ms] = await Promise.all([
        supabase.from('profiles').select('longest_streak, streak_freezes').eq('id', userId).single(),
        supabase.from('streak_milestones').select('milestone, achieved_at').eq('user_id', userId),
      ]);
      if (p.data) setStats({ longest: p.data.longest_streak ?? 0, freezes: p.data.streak_freezes ?? 0 });
      setAchieved(Object.fromEntries((ms.data ?? []).map(r => [r.milestone, r.achieved_at])));
      setCheers(await fetchReceivedCheers(userId, 14, 10));
    })();
  }, [userId, streak]);

  // Dias do mês que está na tela
  useEffect(() => {
    if (!userId) return;
    const first = toDayStr(new Date(month.y, month.m, 1));
    const last = toDayStr(new Date(month.y, month.m + 1, 0));
    let alive = true;
    supabase.from('streak_days').select('day, kind').eq('user_id', userId).gte('day', first).lte('day', last)
      .then(({ data }) => { if (alive) setDays(Object.fromEntries((data ?? []).map(r => [r.day, r.kind]))); });
    return () => { alive = false; };
  }, [userId, month, streak]);

  const cells = useMemo(() => monthCells(month.y, month.m), [month]);
  const todayStr = toDayStr(now);
  const isCurrentMonth = month.y === now.getFullYear() && month.m === now.getMonth();

  const shiftMonth = useCallback((delta) => {
    setMonth(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }, []);

  return (
    <View>
      <CollapsibleSection title="Ofensiva" summary={noNumbers ? undefined : `${streak} ${streak === 1 ? 'dia' : 'dias'}`} headerStyle={styles.sectionHeader}>
      {!noNumbers && (
        <View style={styles.statsRow}>
          <Stat icon="flame" color={colors.primary} value={streak} label={streak === 1 ? 'dia seguido' : 'dias seguidos'} />
          <Stat icon="ribbon-outline" color={GOLD} value={stats.longest} label="recorde" />
          <Stat icon="snow" color={FREEZE_BLUE} value={`${stats.freezes}/${MAX_FREEZES}`} label="congelamentos" />
        </View>
      )}

      <View style={styles.calendar}>
        <View style={styles.monthHeader}>
          <TouchableOpacity onPress={() => shiftMonth(-1)} hitSlop={10} accessibilityLabel="Mês anterior">
            <Ionicons name="chevron-back" size={22} color={colors.textStrong} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>{MONTH_NAMES[month.m]} {month.y}</Text>
          <TouchableOpacity onPress={() => shiftMonth(1)} disabled={isCurrentMonth} hitSlop={10} accessibilityLabel="Próximo mês">
            <Ionicons name="chevron-forward" size={22} color={isCurrentMonth ? colors.lightGray : colors.textStrong} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAY_INITIALS.map((w, i) => <Text key={i} style={styles.weekday}>{w}</Text>)}
        </View>
        <View style={styles.grid}>
          {cells.map((c, i) => (
            <DayCell key={c?.key ?? `e${i}`} cell={c} kind={c ? days[c.key] : undefined} isToday={c?.key === todayStr} isFuture={!!c && c.key > todayStr} />
          ))}
        </View>

        <View style={styles.legend}>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.primary }]} /><Text style={styles.legendText}>Refeição postada</Text></View>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: FREEZE_BLUE }]} /><Text style={styles.legendText}>Congelamento</Text></View>
        </View>
      </View>

      <Text style={styles.hint}>
        Você ganha 1 congelamento por semana (guarda até {MAX_FREEZES}). Se faltar um dia, ele protege a sua sequência automaticamente.
      </Text>
      </CollapsibleSection>

      <CollapsibleSection title="Conquistas de ofensiva" summary={noNumbers ? undefined : `${Object.keys(achieved).length} de ${MILESTONES.length}`} headerStyle={styles.sectionHeader}>
      <View style={styles.milestones}>
        {MILESTONES.map(m => (
          <MilestoneRow key={m.days} milestone={m} achievedAt={achieved[m.days]} streak={streak} noNumbers={noNumbers} />
        ))}
      </View>
      </CollapsibleSection>

      <CollapsibleSection title="Torcidas recebidas" summary={cheers.length ? `${cheers.length}` : undefined} headerStyle={styles.sectionHeader}>
        {cheers.length === 0 ? (
          <Text style={styles.hint}>Quando alguém mandar uma torcida pra você, ela aparece aqui.</Text>
        ) : (
          <View style={styles.milestones}>
            {cheers.map(c => (
              <View key={c.id} style={styles.milestone}>
                <Text style={styles.milestoneEmoji}>💚</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.milestoneName}>@{c.sender?.username ?? 'alguém'}</Text>
                  <Text style={styles.milestoneSub}>{cheerText(c.message)} · {new Date(c.created_at).toLocaleDateString('pt-BR')}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </CollapsibleSection>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  sectionHeader: { paddingHorizontal: SPACING.md },
  statsRow:    { flexDirection: 'row', gap: 10, paddingHorizontal: SPACING.md, marginBottom: 12 },
  stat:        { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: colors.lightGray },
  statTop:     { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statValue:   { fontFamily: FONTS.bold, fontSize: 20, color: colors.textStrong },
  statLabel:   { fontFamily: FONTS.regular, fontSize: 11.5, color: colors.textSubtitle, marginTop: 2 },
  calendar:    { marginHorizontal: SPACING.md, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  monthTitle:  { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong },
  weekRow:     { flexDirection: 'row', marginBottom: 4 },
  weekday:     { width: '14.28%', textAlign: 'center', fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },
  grid:        { flexDirection: 'row', flexWrap: 'wrap' },
  cell:        { width: '14.28%', alignItems: 'center', paddingVertical: 3 },
  dayCircle:   { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  dayText:     { fontFamily: FONTS.regular, fontSize: 13, color: colors.textStrong },
  legend:      { flexDirection: 'row', gap: 16, marginTop: 10, paddingHorizontal: 4 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:   { width: 10, height: 10, borderRadius: 5 },
  legendText:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },
  hint:        { fontFamily: FONTS.regular, fontSize: 12.5, lineHeight: 18, color: colors.textSubtitle, paddingHorizontal: SPACING.md, marginTop: 10, marginBottom: 14 },
  milestones:  { paddingHorizontal: SPACING.md, gap: 10, marginBottom: 8 },
  milestone:   { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.lightGray },
  milestoneBadge:    { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 3 },
  milestoneBadgeOn:  { borderColor: GOLD, backgroundColor: '#FFF6E0' },
  milestoneBadgeOff: { borderColor: colors.border, borderStyle: 'dashed', backgroundColor: 'transparent' },
  milestoneEmoji:    { fontSize: 22 },
  milestoneName:     { fontFamily: FONTS.bold, fontSize: 14.5, color: colors.textStrong },
  milestoneSub:      { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
});
