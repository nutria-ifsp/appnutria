// src/components/MealNutritionSummary.js
//
// Resumo nutricional (calorias + macros) mostrado EMBAIXO da foto de um post —
// somente para o DONO do post. Quem usa este componente (PostCard) só o renderiza
// quando o post é da própria pessoa, e a tabela meal_analyses também só deixa o
// dono ler (RLS, migration 20260820000000_meal_analyses_owner_only.sql). Ou seja:
// há duas travas, uma na tela e outra no banco.
//
// Se o post não tiver análise (foi publicado sem IA), o componente não mostra nada.
// Se estiver ativo o "Modo sem números", também não mostra nada.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../supabase';
import { useTheme } from '../context/ThemeContext';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { FONTS, RADIUS } from '../theme';

const fmt = (v) => Math.round((Number(v) || 0) * 10) / 10;

export default function MealNutritionSummary({ postId }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const noNumbers = useNoNumbers();
  const [analysis, setAnalysis] = useState(null);

  useEffect(() => {
    if (noNumbers || !postId) return undefined;
    let cancelled = false;
    (async () => {
      // maybeSingle(): devolve null (em vez de erro) quando o post não tem análise.
      const { data, error } = await supabase
        .from('meal_analyses')
        .select('calories_kcal, carbs_g, protein_g, fat_g, is_estimate')
        .eq('post_id', postId)
        .maybeSingle();
      if (!cancelled && !error) setAnalysis(data);
    })();
    return () => { cancelled = true; };
  }, [postId, noNumbers]);

  if (noNumbers || !analysis) return null;

  return (
    <View style={styles.box} accessibilityLabel="Resumo nutricional estimado da refeição">
      <View style={styles.topRow}>
        <Ionicons name="sparkles" size={13} color={colors.primary} />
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

const makeStyles = (colors) => StyleSheet.create({
  box:        { backgroundColor: colors.lightGray, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 6 },
  topRow:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kcal:       { fontFamily: FONTS.bold, fontSize: 13, color: colors.textStrong },
  onlyYou:    { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginLeft: 'auto' },
  macros:     { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 2 },
  disclaimer: { fontFamily: FONTS.regular, fontSize: 10.5, color: colors.textSubtitle, marginTop: 2 },
});
