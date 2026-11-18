// src/components/MealNutritionSummary.js
//
// Resumo nutricional (calorias + macros, em roxo Premium) mostrado EMBAIXO da foto de um post —
// somente para o DONO do post. O PostCard só renderiza este componente quando o post é da
// própria pessoa, e a tabela meal_analyses também só deixa o dono ler (RLS, migration
// 20260820000000_meal_analyses_owner_only.sql). Ou seja: duas travas, uma na tela e outra no banco.
//
// De onde vêm os dados:
//   - `analysis` já embutido na consulta do feed (useFeed) → desenha direto, sem consulta extra.
//     Valor null = o post não tem análise → não mostra nada.
//   - `analysis` indefinido (post aberto de outra tela, ou publicado agora há pouco) → busca no
//     banco pelo postId; se ainda não existir (a análise é gravada logo DEPOIS do post), tenta de
//     novo uma vez após ~2,5 s.
//
// Se estiver ativo o "Modo sem números", não mostra nada.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../supabase';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { FONTS, RADIUS } from '../theme';

const fmt = (v) => Math.round((Number(v) || 0) * 10) / 10;

export default function MealNutritionSummary({ postId, analysis: analysisProp }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);
  const noNumbers = useNoNumbers();

  // O PostgREST pode devolver o embed como objeto ou como lista de 1 item: tratamos os dois.
  const embedded = analysisProp === undefined
    ? undefined
    : (Array.isArray(analysisProp) ? (analysisProp[0] ?? null) : analysisProp);
  const needsFetch = embedded === undefined;

  const [fetched, setFetched] = useState(null);

  useEffect(() => {
    if (noNumbers || !postId || !needsFetch) return undefined;
    let cancelled = false;
    let timer;

    const load = async (canRetry) => {
      // maybeSingle(): devolve null (em vez de erro) quando o post não tem análise.
      const { data, error } = await supabase
        .from('meal_analyses')
        .select('calories_kcal, carbs_g, protein_g, fat_g, is_estimate')
        .eq('post_id', postId)
        .maybeSingle();
      if (cancelled) return;
      if (!error && data) setFetched(data);
      else if (!error && canRetry) timer = setTimeout(() => load(false), 2500);
    };
    load(true);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [postId, noNumbers, needsFetch]);

  const analysis = needsFetch ? fetched : embedded;
  if (noNumbers || !analysis) return null;

  return (
    <View style={styles.box} accessibilityLabel="Resumo nutricional estimado da refeição">
      <View style={styles.topRow}>
        <View style={styles.aiPill}>
          <Ionicons name="sparkles" size={11} color={P.accent} />
          <Text style={styles.aiPillText}>IA</Text>
        </View>
        <Text style={styles.kcal}>≈ {Math.round(analysis.calories_kcal)} kcal</Text>
        <Text style={styles.onlyYou}>só você vê</Text>
      </View>
      <Text style={styles.macros}>
        Carboidratos {fmt(analysis.carbs_g)} g · Proteínas {fmt(analysis.protein_g)} g · Gorduras {fmt(analysis.fat_g)} g
      </Text>
      <Text style={styles.disclaimer}>Valores estimados por IA — podem variar.</Text>
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  box:        { backgroundColor: P.soft, borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8 },
  topRow:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiPill:     { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: P.deep, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  aiPillText: { fontFamily: FONTS.bold, fontSize: 10, color: P.accent, letterSpacing: 0.5 },
  kcal:       { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  onlyYou:    { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginLeft: 'auto' },
  macros:     { fontFamily: FONTS.medium, fontSize: 12, color: P.mid, marginTop: 4 },
  disclaimer: { fontFamily: FONTS.regular, fontSize: 10.5, color: colors.textSubtitle, marginTop: 2 },
});
