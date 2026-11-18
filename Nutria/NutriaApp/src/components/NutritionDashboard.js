// src/components/NutritionDashboard.js
//
// Dashboard de nutrição (recurso Premium, em roxo), no topo da aba "Progresso" do perfil,
// ACIMA da Ofensiva. Inspirado no app Yazio, com acréscimos. É ENCOLHÍVEL (toque no título;
// a escolha fica guardada no celular). Quando aberto, mostra:
//
//   1. RESUMO DE HOJE: anel de calorias (consumidas · restantes · meta) e três barras de
//      macros (carboidratos, proteína e gordura: consumido / meta).
//   2. PROGRESSO DO MÊS: gráfico de ÁREA, com troca de mês no mesmo modelo do calendário da
//      Ofensiva (setas + "Agosto 2026"). Abaixo dele, botões para trocar o que o gráfico
//      mostra: Todos os macros · Proteínas · Carboidratos · Gorduras. A cada troca o gráfico
//      "cresce" de baixo para cima (pequena animação).
//
// Os dados vêm da função dashboard-report (só soma o que já está salvo em meal_analyses — não
// gasta IA). A ofensiva e o calendário continuam no StreakPanel, logo abaixo.
//
// Sobre a escala: no modo "Todos", as três áreas são mostradas em "% da meta diária"
// (100% = bateu a meta), porque gramas de macros diferentes têm escalas parecidas mas metas
// distintas. Em cada macro isolado, o gráfico usa GRAMAS e uma linha tracejada na meta.
//
// Fica escondido para quem não tem acesso aos recursos Premium e no "Modo sem números".

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Animated, Easing,
} from 'react-native';
import Svg, {
  Circle, Path, Line, Polyline, Defs, LinearGradient, Stop, Text as SvgText,
} from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { hasPremiumAccess } from '../utils/premium';
import { getDashboardReport } from '../utils/aiApi';
import { FONTS, SPACING, RADIUS } from '../theme';

const COLLAPSE_KEY = 'nutria:dashboard:collapsed';

// Cores de cada macro (precisam ser bem diferentes entre si; a legenda sempre traz o nome)
const MACROS = {
  carbs_g:   { label: 'Carboidratos', short: 'Carboidratos', color: '#F59E0B' },
  protein_g: { label: 'Proteínas',    short: 'Proteína',     color: '#3B82F6' },
  fat_g:     { label: 'Gorduras',     short: 'Gordura',      color: '#EC4899' },
};
const MACRO_KEYS = ['carbs_g', 'protein_g', 'fat_g'];

// Botões que trocam a visão do gráfico
const MODES = [
  { key: 'all',       label: 'Todos' },
  { key: 'protein_g', label: 'Proteínas' },
  { key: 'carbs_g',   label: 'Carboidratos' },
  { key: 'fat_g',     label: 'Gorduras' },
];

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const fmtInt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function monthTitle(monthStr) {            // '2026-08' -> 'Agosto 2026'
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}
function shiftMonth(monthStr, delta) {     // '2026-01', -1 -> '2025-12'
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Anima um valor de 0 até 1 sempre que `trigger` muda (usado para o anel e para o gráfico
// "crescerem"). Devolve o valor atual (t). Como a animação mexe em propriedades do SVG, ela roda
// no JavaScript (useNativeDriver: false) — o gráfico é pequeno, então o custo é baixo.
function useGrow(trigger, duration = 650) {
  const anim = useRef(new Animated.Value(0)).current;
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value }) => setT(value));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [trigger]); // eslint-disable-line react-hooks/exhaustive-deps
  return t;
}

// Divide uma série em trechos contínuos: dias sem refeição analisada "quebram" a área (em vez
// de despencar para zero, o que pareceria que a pessoa comeu 0 kcal).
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

// ── Anel de calorias (arco de 270°, como no Yazio) ───────────────────────────
function CalorieRing({ size, consumed, goal, color, track, t, children }) {
  const stroke = Math.max(Math.round(size * 0.085), 10);
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const arc = C * 0.75;                              // 270° do círculo
  const pct = goal > 0 ? Math.min(consumed / goal, 1) : 0;
  const progress = arc * pct * t;                    // t faz o arco "crescer" ao carregar

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {/* trilho */}
        <Circle
          cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={`${arc} ${C}`} rotation={135} origin={`${size / 2}, ${size / 2}`}
        />
        {/* progresso */}
        {progress > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
            strokeLinecap="round" strokeDasharray={`${progress} ${C}`} rotation={135} origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

// ── Gráfico de área do mês ───────────────────────────────────────────────────
function MonthAreaChart({ trend, goal, mode, width, colors, P, t }) {
  const H = 200;
  const padL = 40, padR = 12, padT = 14, padB = 24;
  const plotW = Math.max(width - padL - padR, 1);
  const plotH = H - padT - padB;
  const n = trend.length;
  const baseY = padT + plotH;

  const series = mode === 'all' ? MACRO_KEYS : [mode];
  const asPercent = mode === 'all';                 // "Todos": % da meta; macro isolado: gramas

  // valor plotado de cada ponto
  const valueOf = (day, key) => {
    const g = Number(goal?.[key]) || 0;
    const v = Number(day[key]) || 0;
    return asPercent ? (g > 0 ? (v / g) * 100 : 0) : v;
  };
  const goalOf = (key) => (asPercent ? 100 : Number(goal?.[key]) || 0);

  const hasData = (d) => Number(d.calories_kcal) > 0;   // dia com refeição analisada

  let maxVal = 0;
  for (const key of series) {
    maxVal = Math.max(maxVal, goalOf(key));
    for (const d of trend) if (hasData(d)) maxVal = Math.max(maxVal, valueOf(d, key));
  }
  const yMax = maxVal > 0 ? maxVal * 1.15 : 1;

  const x = (i) => padL + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  // `t` (0→1) faz tudo "crescer" a partir da linha de base ao trocar de visão
  const y = (val) => baseY - (Math.min(val, yMax) / yMax) * plotH * t;

  const xTicks = [0, 7, 14, 21, n - 1].filter((i, idx, arr) => i < n && arr.indexOf(i) === idx);
  const yTicks = asPercent
    ? [0, 50, 100]
    : [0, Math.round(yMax / 2 / 5) * 5, Math.round(goalOf(mode))];
  const tickLabel = (v) => (asPercent ? `${v}%` : `${v}`);

  return (
    <Svg width={width} height={H}>
      <Defs>
        {series.map((key) => (
          <LinearGradient key={key} id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={MACROS[key].color} stopOpacity={series.length > 1 ? 0.38 : 0.5} />
            <Stop offset="1" stopColor={MACROS[key].color} stopOpacity={0.03} />
          </LinearGradient>
        ))}
      </Defs>

      {/* grade e rótulos do eixo Y */}
      {yTicks.map((tick, idx) => (
        <React.Fragment key={`${tick}-${idx}`}>
          <Line x1={padL} x2={padL + plotW} y1={baseY - (tick / yMax) * plotH} y2={baseY - (tick / yMax) * plotH}
            stroke={colors.border} strokeWidth={0.8} />
          <SvgText x={padL - 6} y={baseY - (tick / yMax) * plotH + 4} fontSize={10} fill={colors.textSubtitle} textAnchor="end">
            {tickLabel(tick)}
          </SvgText>
        </React.Fragment>
      ))}

      {/* linha tracejada da META */}
      {series.map((key) => {
        const gy = baseY - (goalOf(key) / yMax) * plotH;
        return (
          <Line key={`goal-${key}`} x1={padL} x2={padL + plotW} y1={gy} y2={gy}
            stroke={series.length > 1 ? colors.textSubtitle : MACROS[key].color}
            strokeWidth={1} strokeDasharray="4 4" opacity={0.8} />
        );
      })}
      <SvgText x={padL + plotW} y={baseY - (goalOf(series[0]) / yMax) * plotH - 4} fontSize={10} fill={colors.textSubtitle} textAnchor="end">
        meta
      </SvgText>

      {/* rótulos do eixo X (dia do mês) */}
      {xTicks.map((i) => (
        <SvgText key={i} x={x(i)} y={H - 6} fontSize={10} fill={colors.textSubtitle} textAnchor="middle">
          {trend[i].date.slice(8, 10).replace(/^0/, '')}
        </SvgText>
      ))}

      {/* áreas + linhas (um trecho por sequência de dias com dados) */}
      {series.map((key) => {
        const pts = trend.map((d, i) => ({ i, v: valueOf(d, key), has: hasData(d) }));
        return buildSegments(pts).map((seg, idx) => {
          if (seg.length === 1) {
            return <Circle key={`${key}-${idx}`} cx={x(seg[0].i)} cy={y(seg[0].v)} r={3.5} fill={MACROS[key].color} />;
          }
          const line = seg.map((p, k) => `${k === 0 ? 'M' : 'L'}${x(p.i)},${y(p.v)}`).join(' ');
          const area = `${line} L${x(seg[seg.length - 1].i)},${baseY} L${x(seg[0].i)},${baseY} Z`;
          return (
            <React.Fragment key={`${key}-${idx}`}>
              <Path d={area} fill={`url(#grad-${key})`} />
              <Polyline
                points={seg.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')}
                fill="none" stroke={MACROS[key].color} strokeWidth={2.2}
                strokeLinejoin="round" strokeLinecap="round"
              />
            </React.Fragment>
          );
        });
      })}
    </Svg>
  );
}

// ── Componente principal ─────────────────────────────────────────────────────
export default function NutritionDashboard() {
  const { profile } = useUser();
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);
  const noNumbers = useNoNumbers();
  const allowed = hasPremiumAccess(profile) && !noNumbers;

  const [collapsed, setCollapsed] = useState(false);
  const [month, setMonth] = useState(null);          // null = mês atual (a função decide)
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('all');
  const [cardWidth, setCardWidth] = useState(0);
  const [chartWidth, setChartWidth] = useState(0);

  // Lembra se a pessoa deixou o dashboard encolhido
  useEffect(() => {
    AsyncStorage.getItem(COLLAPSE_KEY).then((v) => { if (v === '1') setCollapsed(true); }).catch(() => {});
  }, []);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      AsyncStorage.setItem(COLLAPSE_KEY, c ? '0' : '1').catch(() => {});
      return !c;
    });
  }, []);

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

  // Animações: o anel cresce quando os dados de hoje mudam; o gráfico, quando muda a visão ou o mês
  const ringT = useGrow(`${data?.today?.consumed?.calories_kcal ?? 'x'}`);
  const chartT = useGrow(`${mode}|${data?.month ?? 'x'}`, 600);

  if (!allowed) return null;

  const consumed = data?.today?.consumed;
  const goal = data?.today?.goal;
  const goalKcal = Number(goal?.calories_kcal) || 0;
  const eatenKcal = Number(consumed?.calories_kcal) || 0;
  const remaining = Math.max(goalKcal - eatenKcal, 0);
  const over = Math.max(eatenKcal - goalKcal, 0);
  const goalOk = goalKcal > 0;

  const viewing = data?.month;
  const currentMonth = data?.today?.date?.slice(0, 7);
  const canGoNext = !!viewing && !!currentMonth && viewing < currentMonth;
  const hasAnyMeal = !!data?.monthly_trend?.some((d) => Number(d.calories_kcal) > 0);

  // Resumo escrito do que o gráfico mostra (média dos dias com refeição analisada)
  let averageText = null;
  if (data && hasAnyMeal && mode !== 'all') {
    const days = data.monthly_trend.filter((d) => Number(d.calories_kcal) > 0);
    const avg = days.reduce((acc, d) => acc + (Number(d[mode]) || 0), 0) / days.length;
    averageText = `Média nos dias com refeição analisada: ${fmtInt(avg)} g/dia · Meta: ${fmtInt(goal?.[mode])} g`;
  }

  // Tamanho do anel: ~52% da largura útil do cartão (no máximo 190)
  const ringSize = Math.min(190, Math.max(Math.round((cardWidth - 2 * SPACING.md) * 0.52), 130));

  return (
    <View style={styles.wrap}>
      {/* Cabeçalho: toque para encolher/expandir */}
      <TouchableOpacity
        style={styles.header}
        onPress={toggleCollapsed}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        accessibilityLabel="Nutrição. Toque para encolher ou expandir"
      >
        <View style={styles.headerIcon}>
          <Ionicons name="nutrition" size={18} color={P.onMain} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Nutrição</Text>
          {collapsed && data ? (
            <Text style={styles.headerSummary}>
              {goalOk ? (over > 0 ? `${fmtInt(over)} kcal acima da meta` : `${fmtInt(remaining)} kcal restantes hoje`) : 'Defina sua meta calórica'}
            </Text>
          ) : null}
        </View>
        <View style={styles.premiumPill}>
          <Ionicons name="diamond" size={10} color={P.accent} />
          <Text style={styles.premiumPillText}>PREMIUM</Text>
        </View>
        <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={22} color={P.main} />
      </TouchableOpacity>

      {!collapsed && (
        <View>
          {loading && !data && <ActivityIndicator color={P.main} style={{ marginVertical: SPACING.lg }} />}

          {error && (
            <View style={styles.card}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={() => load(month)} style={styles.retryBtn} accessibilityRole="button">
                <Text style={styles.retryText}>Tentar de novo</Text>
              </TouchableOpacity>
            </View>
          )}

          {data && (
            <>
              {/* ── RESUMO ─────────────────────────────────────────── */}
              <View style={styles.card} onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Resumo</Text>
                  <View style={styles.todayChip}><Text style={styles.todayChipText}>Hoje</Text></View>
                </View>

                {!goalOk ? (
                  <Text style={styles.muted}>
                    Sua meta calórica ainda não foi definida. Atualize seus dados no menu do perfil para ver o progresso.
                  </Text>
                ) : (
                  <View style={styles.ringRow}>
                    <View style={styles.sideCol}>
                      <Text style={styles.sideValue}>{fmtInt(eatenKcal)}</Text>
                      <Text style={styles.sideLabel}>Consumidas</Text>
                    </View>

                    <CalorieRing size={ringSize} consumed={eatenKcal} goal={goalKcal} color={over > 0 ? '#E08E00' : P.main} track={P.soft} t={ringT}>
                      <Text style={styles.ringValue}>{fmtInt(over > 0 ? over : remaining)}</Text>
                      <Text style={styles.ringLabel}>{over > 0 ? 'Acima da meta' : 'Restantes'}</Text>
                    </CalorieRing>

                    <View style={styles.sideCol}>
                      <Text style={styles.sideValue}>{fmtInt(goalKcal)}</Text>
                      <Text style={styles.sideLabel}>Meta</Text>
                    </View>
                  </View>
                )}

                {/* Macros de hoje */}
                <View style={styles.macroBars}>
                  {MACRO_KEYS.map((key) => {
                    const c = Number(consumed?.[key]) || 0;
                    const g = Number(goal?.[key]) || 0;
                    const pct = g > 0 ? Math.min(c / g, 1) * 100 : 0;
                    return (
                      <View key={key} style={styles.macroCol}>
                        <Text style={styles.macroLabel}>{MACROS[key].short}</Text>
                        <View style={styles.macroTrack}>
                          <View style={[styles.macroFill, { width: `${pct * ringT}%`, backgroundColor: MACROS[key].color }]} />
                        </View>
                        <Text style={styles.macroValue}>{fmtInt(c)} / {fmtInt(g)} g</Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* ── PROGRESSO DO MÊS ───────────────────────────────── */}
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Progresso do mês</Text>
                  {/* Troca de mês: mesmo modelo do calendário da Ofensiva */}
                  <View style={styles.monthNav}>
                    <TouchableOpacity
                      onPress={() => setMonth(shiftMonth(viewing, -1))}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel="Mês anterior"
                    >
                      <Ionicons name="chevron-back" size={22} color={colors.textStrong} />
                    </TouchableOpacity>
                    <Text style={styles.monthText}>{monthTitle(viewing)}</Text>
                    <TouchableOpacity
                      onPress={() => setMonth(shiftMonth(viewing, 1))}
                      disabled={!canGoNext}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel="Próximo mês"
                    >
                      <Ionicons name="chevron-forward" size={22} color={canGoNext ? colors.textStrong : colors.lightGray} />
                    </TouchableOpacity>
                  </View>
                </View>

                {hasAnyMeal && goalOk ? (
                  <View onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
                    {chartWidth > 0 && (
                      <MonthAreaChart trend={data.monthly_trend} goal={goal} mode={mode} width={chartWidth} colors={colors} P={P} t={chartT} />
                    )}

                    {/* Legenda (no modo "Todos", mostra qual cor é qual macro) */}
                    {mode === 'all' && (
                      <View style={styles.legend}>
                        {MACRO_KEYS.map((key) => (
                          <View key={key} style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: MACROS[key].color }]} />
                            <Text style={styles.legendText}>{MACROS[key].label}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {/* Botões que trocam a visão do gráfico */}
                    <View style={styles.modeRow}>
                      {MODES.map((m) => {
                        const on = mode === m.key;
                        const color = m.key === 'all' ? P.main : MACROS[m.key].color;
                        return (
                          <TouchableOpacity
                            key={m.key}
                            style={[styles.modeBtn, { borderColor: color }, on && { backgroundColor: color }]}
                            onPress={() => setMode(m.key)}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                          >
                            <Text style={[styles.modeBtnText, { color: on ? '#FFFFFF' : color }]} numberOfLines={1}>{m.label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {averageText ? <Text style={styles.average}>{averageText}</Text> : null}
                    <Text style={styles.footnote}>
                      {mode === 'all'
                        ? 'Cada área mostra o quanto você consumiu da meta do dia (100% = meta atingida). '
                        : 'A linha tracejada é a sua meta diária. '}
                      Dias sem refeição analisada ficam sem área. Valores estimados por IA.
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.muted}>
                    {goalOk
                      ? 'Ainda não há refeições analisadas neste mês. Use “Analisar com IA” ao publicar uma refeição.'
                      : 'Defina sua meta calórica para ver o gráfico.'}
                  </Text>
                )}
              </View>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  wrap:         { marginTop: SPACING.sm },
  header:       { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SPACING.md, paddingVertical: 10 },
  headerIcon:   { width: 34, height: 34, borderRadius: 17, backgroundColor: P.main, alignItems: 'center', justifyContent: 'center' },
  headerTitle:  { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  headerSummary:{ fontFamily: FONTS.medium, fontSize: 12.5, color: P.mid, marginTop: 1 },
  premiumPill:  { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: P.deep, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  premiumPillText: { fontFamily: FONTS.bold, fontSize: 9.5, color: P.accent, letterSpacing: 0.6 },

  card:         { backgroundColor: colors.surface, borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.xl, padding: SPACING.md, marginHorizontal: SPACING.md, marginBottom: SPACING.sm },
  cardHeader:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm },
  cardTitle:    { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  todayChip:    { backgroundColor: P.soft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: RADIUS.full },
  todayChipText:{ fontFamily: FONTS.bold, fontSize: 12.5, color: P.mid },
  muted:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19 },
  errorText:    { fontFamily: FONTS.medium, fontSize: 13, color: colors.danger, lineHeight: 19 },
  retryBtn:     { alignSelf: 'flex-start', paddingVertical: 8 },
  retryText:    { fontFamily: FONTS.bold, fontSize: 13, color: P.main, textDecorationLine: 'underline' },

  ringRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sideCol:      { flex: 1, alignItems: 'center' },
  sideValue:    { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong },
  sideLabel:    { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 2 },
  ringValue:    { fontFamily: FONTS.bold, fontSize: 30, color: colors.textStrong },
  ringLabel:    { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginTop: -2 },

  macroBars:    { flexDirection: 'row', gap: 12, marginTop: SPACING.md },
  macroCol:     { flex: 1, alignItems: 'center' },
  macroLabel:   { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle },
  macroTrack:   { alignSelf: 'stretch', height: 7, borderRadius: 4, backgroundColor: P.soft, overflow: 'hidden', marginVertical: 6 },
  macroFill:    { height: 7, borderRadius: 4 },
  macroValue:   { fontFamily: FONTS.bold, fontSize: 12, color: colors.textStrong },

  monthNav:     { flexDirection: 'row', alignItems: 'center', gap: 4 },
  monthText:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong, minWidth: 104, textAlign: 'center' },

  legend:       { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  legendItem:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:    { width: 10, height: 10, borderRadius: 5 },
  legendText:   { fontFamily: FONTS.regular, fontSize: 12, color: colors.textStrong },

  modeRow:      { flexDirection: 'row', gap: 6, marginTop: SPACING.sm },
  modeBtn:      { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 2, borderRadius: RADIUS.full, borderWidth: 1.5 },
  modeBtnText:  { fontFamily: FONTS.bold, fontSize: 11.5 },
  average:      { fontFamily: FONTS.medium, fontSize: 12, color: P.mid, marginTop: 10, lineHeight: 17 },
  footnote:     { fontFamily: FONTS.regular, fontSize: 11.5, color: colors.textSubtitle, marginTop: 8, lineHeight: 16 },
});
