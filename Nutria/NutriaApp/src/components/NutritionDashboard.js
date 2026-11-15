// src/components/NutritionDashboard.js
//
// Dashboard de progresso nutricional, mostrado na aba "Progresso" do perfil:
//   1. "Hoje": calorias e macros consumidos vs. meta do dia (barras de progresso).
//   2. "Evolução do mês": gráfico de linhas, uma linha por item (calorias, carboidratos,
//      proteínas, gorduras), cada uma com sua cor e legenda.
//
// Os dados vêm da função dashboard-report (que só soma o que já está salvo em
// meal_analyses — não gasta IA). A ofensiva e o calendário já aparecem no StreakPanel,
// por isso não são repetidos aqui.
//
// DECISÃO DO GRÁFICO: calorias (~2000) e macros (~100 g) têm escalas muito diferentes;
// no mesmo eixo, os macros virariam uma linha achatada no chão. Por isso o eixo mostra
// "% da meta diária" de cada item (100% = bateu a meta) e todas as linhas ficam
// comparáveis.
//
// Fica escondido para quem não tem acesso aos recursos de IA e no "Modo sem números".

import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import Svg, { Polyline, Line, Circle, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { hasPremiumAccess } from '../utils/premium';
import { getDashboardReport } from '../utils/aiApi';
import { FONTS, SPACING, RADIUS } from '../theme';

// Itens do dashboard. "key" é o campo vindo da função; as cores precisam ser
// bem diferentes entre si (e a legenda sempre traz o nome, para não depender só de cor).
const SERIES = [
  { key: 'calories_kcal', label: 'Calorias',      unit: 'kcal', color: '#FE4A01' },
  { key: 'carbs_g',       label: 'Carboidratos',  unit: 'g',    color: '#F5A623' },
  { key: 'protein_g',     label: 'Proteínas',     unit: 'g',    color: '#3B82F6' },
  { key: 'fat_g',         label: 'Gorduras',      unit: 'g',    color: '#8E44AD' },
];

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function monthLabel(monthStr) {           // '2026-08' -> 'agosto de 2026'
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

function shiftMonth(monthStr, delta) {    // '2026-01', -1 -> '2025-12'
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Divide uma série em trechos contínuos: dias sem refeição analisada "quebram" a linha
// (em vez de despencar para zero, o que pareceria que a pessoa comeu 0 kcal).
function buildSegments(points) {
  const segments = [];
  let current = [];
  for (const p of points) {
    if (p.has) current.push(p);
    else { if (current.length) segments.push(current); current = []; }
  }
  if (current.length) segments.push(current);
  return segments;
}

// ── Gráfico de linhas ────────────────────────────────────────────────────────
function MonthChart({ trend, goal, colors, width }) {
  const H = 190;
  const padL = 38, padR = 10, padT = 10, padB = 24;
  const plotW = Math.max(width - padL - padR, 1);
  const plotH = H - padT - padB;
  const n = trend.length;

  // Calcula, para cada série, o % da meta de cada dia.
  const seriesPoints = SERIES.map((s) => {
    const g = Number(goal?.[s.key]) || 0;
    const pts = trend.map((d, i) => {
      const has = g > 0 && Number(d.calories_kcal) > 0; // "tem refeição analisada neste dia"
      const pct = g > 0 ? (Number(d[s.key]) / g) * 100 : 0;
      return { i, pct, has };
    });
    return { ...s, pts };
  });

  const maxPct = Math.max(100, ...seriesPoints.flatMap((s) => s.pts.filter((p) => p.has).map((p) => p.pct)));
  const yMax = Math.max(120, Math.ceil(maxPct / 20) * 20);

  const x = (i) => padL + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (pct) => padT + plotH - (Math.min(pct, yMax) / yMax) * plotH;

  // Marcas do eixo X (dias 1, 8, 15, 22 e o último) e do eixo Y (0%, 50%, 100%)
  const xTicks = [0, 7, 14, 21, n - 1].filter((i, idx, arr) => i < n && arr.indexOf(i) === idx);
  const yTicks = [0, 50, 100];

  return (
    <Svg width={width} height={H}>
      {/* linhas de grade + rótulos do eixo Y */}
      {yTicks.map((t) => (
        <React.Fragment key={t}>
          <Line
            x1={padL} x2={padL + plotW} y1={y(t)} y2={y(t)}
            stroke={t === 100 ? colors.textSubtitle : colors.border}
            strokeWidth={t === 100 ? 1 : 0.8}
            strokeDasharray={t === 100 ? '4 4' : undefined}
          />
          <SvgText x={padL - 6} y={y(t) + 4} fontSize={10} fill={colors.textSubtitle} textAnchor="end">
            {t}%
          </SvgText>
        </React.Fragment>
      ))}

      {/* rótulos do eixo X (dia do mês) */}
      {xTicks.map((i) => (
        <SvgText key={i} x={x(i)} y={H - 6} fontSize={10} fill={colors.textSubtitle} textAnchor="middle">
          {trend[i].date.slice(8, 10).replace(/^0/, '')}
        </SvgText>
      ))}

      {/* uma linha (ou pontos soltos) por série */}
      {seriesPoints.map((s) =>
        buildSegments(s.pts).map((seg, idx) =>
          seg.length === 1 ? (
            <Circle key={`${s.key}-${idx}`} cx={x(seg[0].i)} cy={y(seg[0].pct)} r={3.5} fill={s.color} />
          ) : (
            <Polyline
              key={`${s.key}-${idx}`}
              points={seg.map((p) => `${x(p.i)},${y(p.pct)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ),
        ),
      )}
    </Svg>
  );
}

// ── Componente principal ─────────────────────────────────────────────────────
export default function NutritionDashboard() {
  const { profile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const noNumbers = useNoNumbers();
  const allowed = hasPremiumAccess(profile) && !noNumbers;

  const [month, setMonth] = useState(null);      // null = mês atual (a função decide)
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [chartWidth, setChartWidth] = useState(0);

  const load = useCallback(async (m) => {
    setLoading(true);
    setError(null);
    try {
      setData(await getDashboardReport(m ?? undefined));
    } catch (e) {
      setError(e.message || 'Não foi possível carregar o dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Recarrega sempre que a aba ganha foco (ex.: depois de publicar uma refeição) ou o mês muda.
  useFocusEffect(useCallback(() => {
    if (allowed) load(month);
  }, [allowed, month, load]));

  if (!allowed) return null;

  const currentMonth = data?.today?.date?.slice(0, 7);
  const viewing = data?.month;
  const canGoNext = !!viewing && !!currentMonth && viewing < currentMonth;
  const hasAnyMeal = !!data?.monthly_trend?.some((d) => Number(d.calories_kcal) > 0);
  const goalOk = Number(data?.today?.goal?.calories_kcal) > 0;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Nutrição</Text>

      {loading && !data && <ActivityIndicator color={colors.primary} style={{ marginVertical: SPACING.md }} />}

      {error && (
        <View>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => load(month)} style={styles.retryBtn} accessibilityRole="button">
            <Text style={styles.retryText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}

      {data && (
        <>
          {/* ── Hoje ─────────────────────────────────────────────── */}
          <Text style={styles.sectionLabel}>Hoje</Text>
          {!goalOk && (
            <Text style={styles.muted}>
              Sua meta calórica ainda não foi definida. Atualize seus dados no menu do perfil para ver o progresso.
            </Text>
          )}
          {SERIES.map((s) => {
            const consumed = Number(data.today.consumed?.[s.key]) || 0;
            const goal = Number(data.today.goal?.[s.key]) || 0;
            const pct = goal > 0 ? Math.min((consumed / goal) * 100, 100) : 0;
            return (
              <View key={s.key} style={styles.barRow}>
                <View style={styles.barHeader}>
                  <Text style={styles.barLabel}>{s.label}</Text>
                  <Text style={styles.barValue}>
                    {Math.round(consumed)} / {Math.round(goal)} {s.unit}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: s.color }]} />
                </View>
              </View>
            );
          })}

          {/* ── Evolução do mês ──────────────────────────────────── */}
          <View style={styles.monthHeader}>
            <Text style={styles.sectionLabel}>Evolução do mês</Text>
            <View style={styles.monthNav}>
              <TouchableOpacity
                onPress={() => setMonth(shiftMonth(viewing, -1))}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Mês anterior"
              >
                <Ionicons name="chevron-back" size={20} color={colors.textStrong} />
              </TouchableOpacity>
              <Text style={styles.monthText}>{monthLabel(viewing)}</Text>
              <TouchableOpacity
                onPress={() => setMonth(shiftMonth(viewing, 1))}
                disabled={!canGoNext}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Próximo mês"
              >
                <Ionicons name="chevron-forward" size={20} color={canGoNext ? colors.textStrong : colors.border} />
              </TouchableOpacity>
            </View>
          </View>

          {hasAnyMeal && goalOk ? (
            <View onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
              {chartWidth > 0 && (
                <MonthChart trend={data.monthly_trend} goal={data.today.goal} colors={colors} width={chartWidth} />
              )}
              {/* Legenda: cor + nome de cada linha */}
              <View style={styles.legend}>
                {SERIES.map((s) => (
                  <View key={s.key} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                    <Text style={styles.legendText}>{s.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.footnote}>
                Cada linha mostra o quanto você consumiu em relação à sua meta do dia (100% = meta atingida).
                Dias sem refeição analisada ficam sem ponto. Valores estimados por IA.
              </Text>
            </View>
          ) : (
            <Text style={styles.muted}>
              {goalOk
                ? 'Ainda não há refeições analisadas neste mês. Use "Analisar com IA" ao publicar uma refeição.'
                : 'Defina sua meta calórica para ver o gráfico.'}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card:         { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACING.md, marginHorizontal: SPACING.md, marginTop: SPACING.md },
  title:        { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, marginBottom: 4 },
  sectionLabel: { fontFamily: FONTS.bold, fontSize: 13, color: colors.textStrong, marginTop: SPACING.sm, marginBottom: 6 },
  muted:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19 },
  errorText:    { fontFamily: FONTS.medium, fontSize: 13, color: colors.danger, lineHeight: 19 },
  retryBtn:     { alignSelf: 'flex-start', paddingVertical: 8 },
  retryText:    { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary, textDecorationLine: 'underline' },

  barRow:       { marginBottom: 10 },
  barHeader:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barLabel:     { fontFamily: FONTS.medium, fontSize: 13, color: colors.textStrong },
  barValue:     { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle },
  barTrack:     { height: 8, borderRadius: 4, backgroundColor: colors.lightGray, overflow: 'hidden' },
  barFill:      { height: 8, borderRadius: 4 },

  monthHeader:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.sm },
  monthNav:     { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm },
  monthText:    { fontFamily: FONTS.medium, fontSize: 12.5, color: colors.textStrong, minWidth: 110, textAlign: 'center' },

  legend:       { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  legendItem:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:    { width: 10, height: 10, borderRadius: 5 },
  legendText:   { fontFamily: FONTS.regular, fontSize: 12, color: colors.textStrong },
  footnote:     { fontFamily: FONTS.regular, fontSize: 11.5, color: colors.textSubtitle, marginTop: 8, lineHeight: 16 },
});
