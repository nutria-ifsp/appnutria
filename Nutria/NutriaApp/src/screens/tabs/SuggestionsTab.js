// src/screens/tabs/SuggestionsTab.js
//
// Aba "Sugestões". Tem duas versões:
//   - SuggestionsPremium (roxo): para quem tem acesso aos recursos Premium (utils/premium.js).
//     Tem duas abas deslizantes, no mesmo modelo de Perfil | Progresso:
//       "Sugestões" → receitas geradas por IA, uma refeição por vez (função suggest-meals);
//       "Despensa"  → lista dos alimentos que a pessoa tem em casa (PantryPanel).
//   - WaitlistView: o antigo Fake Door Test (lista de espera, premium_waitlist), mostrado
//     para quem ainda não tem acesso.
// O componente exportado só escolhe qual das duas mostrar.

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Animated, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUser } from '../../context/UserContext';
import { useTheme } from '../../context/ThemeContext';
import { hasPremiumAccess } from '../../utils/premium';
import { suggestMealSection } from '../../utils/aiApi';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import { usePremiumColors } from '../../theme/premium';
import RecipeSuggestionCard from '../../components/RecipeSuggestionCard';
import PantryPanel from '../../components/PantryPanel';
import AILoading from '../../components/AILoading';
import AIErrorView from '../../components/AIErrorView';
import AIEmptyState from '../../components/AIEmptyState';
import { FONTS, SPACING, RADIUS } from '../../theme';

const PURPLE       = '#7C3AED';
const PURPLE_LIGHT = '#F3EEFF';
const PURPLE_DARK  = '#1E1040';

const VALUE_PROPS = [
  {
    icon: 'scan-outline',
    title: 'Escaneamento inteligente',
    desc: 'Fotografe seus ingredientes ou o cardápio e deixe a IA identificar o que você tem disponível.',
  },
  {
    icon: 'fitness-outline',
    title: 'Metas direcionadas',
    desc: 'Sugestões calculadas a partir da sua Taxa Metabólica Basal e do seu objetivo nutricional.',
  },
  {
    icon: 'restaurant-outline',
    title: 'Distribuição automática',
    desc: 'Receba ideias instantâneas para as 5 refeições do dia usando o que você já tem em casa.',
  },
];

function WaitlistView() {
  const { profile, updateProfile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [joined,  setJoined]  = useState(false);
  const [loading, setLoading] = useState(false);

  const fadeIn    = useRef(new Animated.Value(0)).current;
  const badgePulse = useRef(new Animated.Value(0.9)).current;

  // Estado inicial: já está na lista?
  useEffect(() => {
    setJoined(!!profile?.premium_waitlist);
  }, [profile?.premium_waitlist]);

  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(badgePulse, { toValue: 1, duration: 1300, useNativeDriver: true }),
        Animated.timing(badgePulse, { toValue: 0.9, duration: 1300, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const handleJoinWaitlist = async () => {
    if (joined || loading) return;
    setLoading(true);
    try {
      await updateProfile({ premium_waitlist: true });
      setJoined(true);
    } catch {
      // updateProfile já loga o erro; mantém o botão disponível para nova tentativa
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await updateProfile({ premium_waitlist: false });
      setJoined(false);
    } catch {
      // mantém o estado atual em caso de erro
    } finally {
      setLoading(false);
    }
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Badge */}
        <Animated.View style={[styles.badge, { transform: [{ scale: badgePulse }] }]}>
          <Ionicons name="diamond-outline" size={13} color="#C4B5FD" />
          <Text style={styles.badgeText}>NUTRIA PREMIUM</Text>
        </Animated.View>

        {/* Hero */}
        <View style={styles.iconWrap}>
          <Ionicons name="sparkles" size={42} color={PURPLE} />
        </View>
        <Text style={styles.title}>Inteligência Artificial{'\n'}na sua rotina</Text>
        <Text style={styles.subtitle}>
          Em breve, a Nutria vai transformar o que você tem em casa em um cardápio sob medida para os seus objetivos — sem esforço, todos os dias.
        </Text>

        {/* Proposta de valor */}
        <View style={styles.propsWrap}>
          {VALUE_PROPS.map((p, i) => (
            <View key={i} style={styles.propRow}>
              <View style={styles.propIcon}>
                <Ionicons name={p.icon} size={22} color={PURPLE} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.propTitle}>{p.title}</Text>
                <Text style={styles.propDesc}>{p.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* CTA */}
        <TouchableOpacity
          style={[styles.cta, joined && styles.ctaJoined]}
          onPress={handleJoinWaitlist}
          disabled={joined || loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : joined ? (
            <>
              <Ionicons name="checkmark-circle" size={18} color="#FFF" />
              <Text style={styles.ctaText}>Você está na lista</Text>
            </>
          ) : (
            <>
              <Ionicons name="diamond-outline" size={16} color="#FFF" />
              <Text style={styles.ctaText}>Entrar para a lista de espera</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.footnote}>
          {joined
            ? 'Avisaremos assim que o Premium estiver disponível.'
            : 'Seja um dos primeiros a experimentar quando lançarmos.'}
        </Text>

        {/* Sair da lista — só aparece se já está na lista */}
        {joined && (
          <TouchableOpacity onPress={handleLeaveWaitlist} disabled={loading} style={styles.leaveBtn}>
            <Text style={styles.leaveText}>Sair da lista de espera</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    </Animated.View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container:   { flex: 1, backgroundColor: colors.background },
  scroll:      { alignItems: 'center', paddingHorizontal: 24, paddingTop: 28 },

  badge:       { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PURPLE_DARK, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, marginBottom: 22 },
  badgeText:   { fontFamily: FONTS.bold, fontSize: 11, color: '#C4B5FD', letterSpacing: 1.5 },

  iconWrap:    { width: 84, height: 84, borderRadius: 42, backgroundColor: PURPLE_LIGHT, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title:       { fontFamily: FONTS.bold, fontSize: 24, color: colors.textStrong, textAlign: 'center', lineHeight: 31, marginBottom: 12 },
  subtitle:    { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', lineHeight: 22, marginBottom: 30 },

  propsWrap:   { width: '100%', gap: 18, marginBottom: 32 },
  propRow:     { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  propIcon:    { width: 44, height: 44, borderRadius: 12, backgroundColor: PURPLE_LIGHT, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  propTitle:   { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, marginBottom: 3 },
  propDesc:    { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19 },

  cta:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, paddingVertical: 16, paddingHorizontal: 24, borderRadius: 14, width: '100%', shadowColor: PURPLE, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  ctaJoined:   { backgroundColor: PURPLE_DARK, shadowColor: PURPLE_DARK },
  ctaText:     { fontFamily: FONTS.bold, fontSize: 15, color: '#FFF' },

  footnote:    { fontFamily: FONTS.regular, fontSize: 12, color: '#AAA', textAlign: 'center', marginTop: 14 },
  leaveBtn:    { marginTop: 12, paddingVertical: 6 },
  leaveText:   { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, textDecorationLine: 'underline' },
});

// ════════════════════════════════════════════════════════════════════════════
// NOVO — Sugestões de refeição com IA (roxo Premium) + Despensa
// ════════════════════════════════════════════════════════════════════════════

// Ordem das refeições na tela (as chaves são as da função suggest-meals).
const MEAL_ORDER = ['cafe_da_manha', 'almoco', 'lanche_da_tarde', 'jantar', 'lanche_da_noite'];
const MEAL_SECTIONS = {
  cafe_da_manha:   '☕ Café da manhã',
  almoco:          '🍽️ Almoço',
  lanche_da_tarde: '🥪 Lanche da tarde',
  jantar:          '🌙 Jantar',
  lanche_da_noite: '🍎 Lanche da noite',
};

// Data local de hoje como "AAAA-MM-DD" (as sugestões ficam guardadas por dia).
function todayKey() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Aba do topo (mesmo modelo do SectionTab do perfil, mas roxa)
function TopTab({ label, icon, active, onPress, styles, P, colors }) {
  return (
    <TouchableOpacity
      style={[styles.topTab, active && styles.topTabActive]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Ionicons name={icon} size={17} color={active ? P.main : colors.textSubtitle} />
      <Text style={[styles.topTabText, active && { color: P.main }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function SuggestionsPremium() {
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makePremiumStyles(colors, P), [colors, P]);
  const userId = session?.user?.id;

  const [tab, setTab] = useState('suggestions');     // 'suggestions' | 'pantry'
  // Estado de cada refeição: { status: 'loading' | 'done' | 'error', data, error }
  const [sections, setSections] = useState({});
  const [generating, setGenerating] = useState(false);

  // Gerar as receitas gasta IA, então guardamos o resultado no celular, por usuário e por dia:
  // ao voltar para a aba, ele reaparece sem gerar de novo. Se a pessoa mudar a despensa, é só
  // tocar em "Gerar novas sugestões".
  const cacheKey = `nutria:suggestions:v2:${userId}:${todayKey()}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (!cached || cancelled) return;
        const saved = JSON.parse(cached);
        const restored = {};
        for (const k of Object.keys(saved)) restored[k] = { status: 'done', data: saved[k] };
        setSections(restored);
      } catch { /* sem cache: segue com a tela vazia */ }
    })();
    return () => { cancelled = true; };
  }, [cacheKey]);

  // Guarda no celular as refeições que deram certo (quando nada está sendo gerado)
  useEffect(() => {
    if (generating) return;
    const done = {};
    for (const k of Object.keys(sections)) {
      if (sections[k]?.status === 'done') done[k] = sections[k].data;
    }
    if (Object.keys(done).length > 0) {
      AsyncStorage.setItem(cacheKey, JSON.stringify(done)).catch(() => {});
    }
  }, [sections, generating, cacheKey]);

  // Gera UMA refeição (cada uma é uma chamada separada à IA: mais rápida e, se falhar, só ela precisa ser refeita)
  const generateOne = useCallback(async (mealTime) => {
    setSections((prev) => ({ ...prev, [mealTime]: { status: 'loading' } }));
    try {
      const data = await suggestMealSection(mealTime);
      setSections((prev) => ({ ...prev, [mealTime]: { status: 'done', data } }));
    } catch (e) {
      setSections((prev) => ({ ...prev, [mealTime]: { status: 'error', error: e } }));
    }
  }, []);

  // Gera as 5 refeições ao mesmo tempo; cada seção aparece assim que fica pronta.
  const generateAll = useCallback(async () => {
    if (generating) return;
    setGenerating(true);
    await Promise.all(MEAL_ORDER.map(generateOne));
    setGenerating(false);
  }, [generating, generateOne]);

  const goalLabel = GOAL_LABELS[profile?.goal];

  // Valores derivados
  const entries = MEAL_ORDER.map((k) => ({ key: k, state: sections[k] }));
  const hasAny = entries.some((e) => e.state);
  const doneCount = entries.filter((e) => e.state && e.state.status !== 'loading').length;
  const allFailed = hasAny && !generating && entries.every((e) => e.state?.status === 'error');
  const firstError = entries.find((e) => e.state?.status === 'error')?.state.error;
  // O estado da despensa vem de qualquer refeição já gerada (todas olham a mesma lista)
  const pantrySample = entries.find((e) => e.state?.status === 'done' && e.state.data?.pantry_status)?.state.data;
  const pantryStatus = pantrySample?.pantry_status;
  // Com a despensa vazia, não marcamos ingredientes como "não tem na despensa"
  const showPantryMarks = !!pantryStatus && pantryStatus !== 'vazia';

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cabeçalho */}
        <View style={styles.titleRow}>
          <Text style={styles.title}>Sugestões</Text>
          <View style={styles.premiumPill}>
            <Ionicons name="diamond" size={11} color={P.accent} />
            <Text style={styles.premiumPillText}>PREMIUM</Text>
          </View>
        </View>
        {goalLabel ? (
          <View style={styles.goalChip}>
            <Ionicons name="flag-outline" size={13} color={P.main} />
            <Text style={styles.goalChipText}>Objetivo: {goalLabel}</Text>
          </View>
        ) : null}

        {/* Abas deslizantes: Sugestões | Despensa (mesmo modelo de Perfil | Progresso) */}
        <View style={styles.topTabs}>
          <TopTab label="Sugestões" icon="restaurant-outline" active={tab === 'suggestions'} onPress={() => setTab('suggestions')} styles={styles} P={P} colors={colors} />
          <TopTab label="Despensa" icon="basket-outline" active={tab === 'pantry'} onPress={() => setTab('pantry')} styles={styles} P={P} colors={colors} />
        </View>

        {tab === 'pantry' ? (
          <View style={styles.tabBody}>
            <PantryPanel />
          </View>
        ) : (
          <View style={styles.tabBody}>
            <Text style={styles.subtitle}>
              Ideias simples e baratas para o seu dia, de acordo com o seu objetivo, as suas restrições alimentares e o que você tem em casa.
            </Text>

            <TouchableOpacity
              style={[styles.primaryBtn, generating && styles.btnDisabled]}
              onPress={generateAll}
              disabled={generating}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Ionicons name="sparkles" size={16} color={P.onMain} />
              <Text style={styles.primaryBtnText}>{hasAny ? 'Gerar novas sugestões' : 'Gerar sugestões'}</Text>
            </TouchableOpacity>

            {/* Nada gerado ainda → estado vazio com ícone e mensagem */}
            {!hasAny && !generating && (
              <AIEmptyState
                icon="restaurant-outline"
                title="Nenhuma sugestão ainda"
                message="Toque em “Gerar sugestões” para receber ideias de café da manhã, almoço, lanches e jantar — pensadas para o seu objetivo e para o que você tem na despensa."
              />
            )}

            {/* IA trabalhando → carregamento com progresso (as seções já prontas aparecem logo abaixo) */}
            {generating && (
              <AILoading variant="suggestions" progress={{ done: doneCount, total: MEAL_ORDER.length }} style={{ marginTop: SPACING.md }} />
            )}

            {/* Tudo falhou → tela de erro (cenoura triste) */}
            {allFailed && <AIErrorView error={firstError} onRetry={generateAll} style={{ marginTop: SPACING.md }} />}

            {/* Aviso sobre a despensa */}
            {pantryStatus && pantryStatus !== 'ok' && (
              <View style={styles.pantryBanner}>
                <Ionicons name="information-circle-outline" size={18} color={P.main} />
                <Text style={styles.pantryBannerText}>
                  {pantryStatus === 'vazia'
                    ? 'Sua despensa está vazia, então as sugestões usam ingredientes comuns. Cadastre o que você tem em casa na aba Despensa para receber receitas com base no que já tem.'
                    : (pantrySample?.pantry_status_note || 'Sua despensa não é suficiente para todas as sugestões; algumas usam outros ingredientes.')}
                </Text>
              </View>
            )}

            {/* Seções (cada refeição aparece quando fica pronta) */}
            {!allFailed && entries.map(({ key, state }) => {
              if (!state) return null;
              return (
                <View key={key} style={styles.section}>
                  <Text style={styles.sectionTitle}>{MEAL_SECTIONS[key]}</Text>

                  {state.status === 'loading' && (
                    <View style={styles.sectionLoading}>
                      <ActivityIndicator size="small" color={P.main} />
                      <Text style={styles.sectionLoadingText}>Preparando sugestões…</Text>
                    </View>
                  )}

                  {state.status === 'error' && (
                    <View style={styles.sectionError}>
                      <Text style={styles.sectionErrorText}>{state.error?.message ?? 'Não foi possível gerar esta refeição.'}</Text>
                      {__DEV__ && state.error?.detail ? <Text style={styles.sectionErrorDetail}>{state.error.detail}</Text> : null}
                      <TouchableOpacity style={styles.retrySmall} onPress={() => generateOne(key)} accessibilityRole="button">
                        <Ionicons name="refresh" size={14} color={P.main} />
                        <Text style={styles.retrySmallText}>Tentar de novo</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {state.status === 'done' && (
                    state.data?.applicable === false ? (
                      <Text style={styles.sectionNote}>
                        {state.data.applicability_note || 'Esta refeição normalmente não é necessária para o seu objetivo.'}
                      </Text>
                    ) : (
                      (state.data?.suggestions ?? []).map((sug, i) => (
                        <RecipeSuggestionCard key={`${key}-${sug.type}-${i}`} suggestion={sug} showPantryMarks={showPantryMarks} />
                      ))
                    )
                  )}
                </View>
              );
            })}

            {hasAny && !generating && (
              <Text style={styles.disclaimer}>
                Sugestões geradas por IA. Confira os ingredientes (principalmente se você tem alergias) antes de preparar.
              </Text>
            )}
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    </View>
  );
}

const makePremiumStyles = (colors, P) => StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.background },
  scroll:       { paddingTop: SPACING.lg },
  titleRow:     { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SPACING.md },
  title:        { fontFamily: FONTS.bold, fontSize: 22, color: colors.textStrong },
  premiumPill:  { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: P.deep, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  premiumPillText: { fontFamily: FONTS.bold, fontSize: 10.5, color: P.accent, letterSpacing: 0.7 },
  goalChip:     { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginHorizontal: SPACING.md, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: P.soft, borderWidth: 1, borderColor: P.border },
  goalChipText: { fontFamily: FONTS.medium, fontSize: 12, color: P.mid },

  // Abas (mesmo modelo do perfil: texto + sublinhado), só que em roxo
  topTabs:      { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: P.border, marginTop: SPACING.md },
  topTab:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  topTabActive: { borderBottomColor: P.main },
  topTabText:   { fontFamily: FONTS.bold, fontSize: 14, color: colors.textSubtitle },
  tabBody:      { paddingHorizontal: SPACING.md, paddingTop: SPACING.md },

  subtitle:     { fontFamily: FONTS.regular, fontSize: 13.5, color: colors.textSubtitle, lineHeight: 20 },
  primaryBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: P.main, paddingVertical: 14, borderRadius: RADIUS.md, marginTop: SPACING.md, shadowColor: P.main, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 12, elevation: 5 },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14.5, color: P.onMain },
  btnDisabled:  { opacity: 0.5 },

  pantryBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: SPACING.md, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: P.soft, borderWidth: 1, borderColor: P.border },
  pantryBannerText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textStrong, lineHeight: 18 },

  section:      { marginTop: SPACING.lg },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 17, color: P.mid },
  sectionNote:  { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginTop: 6 },
  sectionLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: P.soft },
  sectionLoadingText: { fontFamily: FONTS.medium, fontSize: 13, color: P.mid },
  sectionError: { marginTop: 10, padding: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.danger },
  sectionErrorText: { fontFamily: FONTS.medium, fontSize: 13, color: colors.textStrong, lineHeight: 19 },
  sectionErrorDetail: { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 4 },
  retrySmall:   { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8 },
  retrySmallText: { fontFamily: FONTS.bold, fontSize: 13, color: P.main },

  disclaimer:   { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, lineHeight: 17, marginTop: SPACING.lg },
});

// Componente exportado: escolhe a versão conforme o acesso da pessoa.
export default function SuggestionsTab() {
  const { profile } = useUser();
  return hasPremiumAccess(profile) ? <SuggestionsPremium /> : <WaitlistView />;
}
