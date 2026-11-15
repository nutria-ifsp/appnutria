// src/screens/tabs/SuggestionsTab.js
//
// Aba "Sugestões". Tem duas versões:
//   - SuggestionsPremium: sugestões de refeição geradas por IA (função suggest-meals),
//     liberada por hasPremiumAccess() (utils/premium.js);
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
import { useNavigation } from '@react-navigation/native';
import { useUser } from '../../context/UserContext';
import { useTheme } from '../../context/ThemeContext';
import { hasPremiumAccess } from '../../utils/premium';
import { suggestMeals } from '../../utils/aiApi';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import RecipeSuggestionCard from '../../components/RecipeSuggestionCard';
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
// NOVO — Sugestões de refeição com IA
// ════════════════════════════════════════════════════════════════════════════

// Seções do dia, na ordem em que aparecem (as chaves vêm da função suggest-meals).
const MEAL_SECTIONS = {
  cafe_da_manha:   '☕ Café da manhã',
  almoco:          '🍽️ Almoço',
  lanche_da_tarde: '🥪 Lanche da tarde',
  jantar:          '🌙 Jantar',
  lanche_da_noite: '🍎 Lanche da noite',
};

// Data local de hoje como "AAAA-MM-DD" (usada para guardar as sugestões do dia).
function todayKey() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function SuggestionsPremium() {
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const styles = useMemo(() => makePremiumStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Gerar as 15 receitas gasta IA (e leva alguns segundos), então guardamos o resultado
  // no celular, por usuário e por dia: ao voltar para a aba, ele reaparece sem gerar de novo.
  // Se a pessoa mudar a despensa, é só tocar em "Gerar novas sugestões".
  const cacheKey = `nutria:suggestions:${userId}:${todayKey()}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached && !cancelled) setData(JSON.parse(cached));
      } catch { /* sem cache: segue sem nada na tela */ }
    })();
    return () => { cancelled = true; };
  }, [cacheKey]);

  const generate = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await suggestMeals();
      setData(result);
      AsyncStorage.setItem(cacheKey, JSON.stringify(result)).catch(() => {});
    } catch (e) {
      setError(e.message || 'Não foi possível gerar as sugestões. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [loading, cacheKey]);

  const goalLabel = GOAL_LABELS[profile?.goal];
  // Com a despensa vazia, não marcamos ingredientes como "não tem na despensa".
  const showPantryMarks = !!data && data.pantry_status !== 'vazia';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Sugestões de refeições</Text>
        {goalLabel ? (
          <View style={styles.goalChip}>
            <Ionicons name="flag-outline" size={13} color={colors.primary} />
            <Text style={styles.goalChipText}>Objetivo: {goalLabel}</Text>
          </View>
        ) : null}
        <Text style={styles.subtitle}>
          Ideias simples e baratas para o seu dia, de acordo com o seu objetivo e com o que você tem em casa.
        </Text>

        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.btnDisabled]}
            onPress={generate}
            disabled={loading}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Ionicons name="sparkles" size={16} color="#FFF" />
            <Text style={styles.primaryBtnText}>{data ? 'Gerar novas sugestões' : 'Gerar sugestões'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={() => navigation.navigate('Pantry')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Ionicons name="basket-outline" size={16} color={colors.primary} />
            <Text style={styles.outlineBtnText}>Minha despensa</Text>
          </TouchableOpacity>
        </View>

        {loading && (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Montando suas sugestões… isso pode levar até um minuto.</Text>
          </View>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}

        {data && (
          <>
            {data.pantry_status !== 'ok' && (
              <View style={styles.pantryBanner}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                <Text style={styles.pantryBannerText}>
                  {data.pantry_status === 'vazia'
                    ? 'Sua despensa está vazia, então as sugestões usam ingredientes comuns. Cadastre o que você tem em casa para receber receitas com base na sua despensa.'
                    : (data.pantry_status_note || 'Sua despensa não é suficiente para todas as sugestões; algumas usam outros ingredientes.')}
                </Text>
              </View>
            )}

            {(data.sections ?? []).map((section) => (
              <View key={section.meal_time} style={styles.section}>
                <Text style={styles.sectionTitle}>{MEAL_SECTIONS[section.meal_time] ?? section.meal_time}</Text>
                {section.applicable === false ? (
                  <Text style={styles.sectionNote}>
                    {section.applicability_note || 'Esta refeição normalmente não é necessária para o seu objetivo.'}
                  </Text>
                ) : (
                  (section.suggestions ?? []).map((sug, i) => (
                    <RecipeSuggestionCard
                      key={`${section.meal_time}-${sug.type}-${i}`}
                      suggestion={sug}
                      showPantryMarks={showPantryMarks}
                    />
                  ))
                )}
              </View>
            ))}

            <Text style={styles.disclaimer}>
              Sugestões geradas por IA. Confira os ingredientes (principalmente se você tem alergias) antes de preparar.
            </Text>
          </>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
    </View>
  );
}

const makePremiumStyles = (colors) => StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.background },
  scroll:       { paddingHorizontal: SPACING.md, paddingTop: SPACING.lg },
  title:        { fontFamily: FONTS.bold, fontSize: 22, color: colors.textStrong },
  goalChip:     { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: colors.lightGray },
  goalChipText: { fontFamily: FONTS.medium, fontSize: 12, color: colors.textStrong },
  subtitle:     { fontFamily: FONTS.regular, fontSize: 13.5, color: colors.textSubtitle, lineHeight: 20, marginTop: 10 },

  buttonRow:    { flexDirection: 'row', gap: 10, marginTop: SPACING.md },
  primaryBtn:   { flex: 1.3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary, paddingVertical: 13, borderRadius: RADIUS.md },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 13.5, color: '#FFF' },
  outlineBtn:   { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: colors.primary },
  outlineBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  btnDisabled:  { opacity: 0.5 },

  loadingBox:   { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: SPACING.md },
  loadingText:  { flex: 1, fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle, lineHeight: 18 },
  errorText:    { fontFamily: FONTS.medium, fontSize: 13, color: colors.danger, marginTop: SPACING.sm, lineHeight: 19 },

  pantryBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: SPACING.md, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: colors.lightGray },
  pantryBannerText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textStrong, lineHeight: 18 },

  section:      { marginTop: SPACING.lg },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  sectionNote:  { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginTop: 6 },

  disclaimer:   { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, lineHeight: 17, marginTop: SPACING.lg },
});

// Componente exportado: escolhe a versão conforme o acesso da pessoa.
export default function SuggestionsTab() {
  const { profile } = useUser();
  return hasPremiumAccess(profile) ? <SuggestionsPremium /> : <WaitlistView />;
}
