// src/components/RecipeBlock.js
//
// Receita de um post de receita: título, tempo e porções sempre visíveis; ingredientes e modo
// de preparo aparecem ao tocar em "Ver receita" (fechados, o feed fica leve).

import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { formatMinutes, formatServings } from '../utils/postTypes';
import { supabase } from '../../supabase';
import { useNoNumbers } from '../hooks/useNoNumbers';
import { FONTS } from '../theme';

// postId + onMadeIt: mostra "Fiz esta receita" e quantas refeições foram feitas com ela (onSeeMade abre a lista)
export default function RecipeBlock({ recipe, postId, onMadeIt, onSeeMade, style }) {
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [madeCount, setMadeCount] = useState(0);

  useEffect(() => {
    if (!postId) return undefined;
    let alive = true;
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('recipe_post_id', postId)
      .then(({ count }) => { if (alive) setMadeCount(count ?? 0); });
    return () => { alive = false; };
  }, [postId]);
  if (!recipe) return null;

  const time = formatMinutes(recipe.time_minutes);
  const servings = formatServings(recipe.servings);

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.title}>{recipe.title}</Text>

      {(time || servings) && (
        <View style={styles.metaRow}>
          {time && (
            <View style={styles.meta}>
              <Ionicons name="time-outline" size={14} color={colors.textSubtitle} />
              <Text style={styles.metaText}>{time}</Text>
            </View>
          )}
          {servings && (
            <View style={styles.meta}>
              <Ionicons name="people-outline" size={14} color={colors.textSubtitle} />
              <Text style={styles.metaText}>{servings}</Text>
            </View>
          )}
        </View>
      )}

      {open && (
        <View style={styles.body}>
          <Text style={styles.section}>Ingredientes</Text>
          {recipe.ingredients?.map((ing, i) => (
            <Text key={`${i}-${ing}`} style={styles.line}>•  {ing}</Text>
          ))}
          <Text style={styles.section}>Modo de preparo</Text>
          {recipe.steps?.map((step, i) => (
            <Text key={`${i}-${step}`} style={styles.line}>{i + 1}.  {step}</Text>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={styles.toggle}
        onPress={() => setOpen(o => !o)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.toggleText}>{open ? 'Esconder receita' : 'Ver receita'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={colors.primary} />
      </TouchableOpacity>

      {onMadeIt && (
        <TouchableOpacity style={styles.madeBtn} onPress={onMadeIt} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
          <Text style={styles.madeBtnText}>Fiz esta receita</Text>
        </TouchableOpacity>
      )}
      {madeCount > 0 && onSeeMade && (
        <TouchableOpacity style={styles.madeLink} onPress={onSeeMade} activeOpacity={0.7} accessibilityRole="button">
          <Text style={styles.madeLinkText}>
            {noNumbers ? 'Ver refeições feitas com esta receita' : `${madeCount} ${madeCount === 1 ? 'refeição feita' : 'refeições feitas'} com esta receita`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card:       { padding: 12, borderRadius: 12, backgroundColor: colors.lightGray, marginBottom: 8 },
  title:      { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  metaRow:    { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  meta:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText:   { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle },
  body:       { marginTop: 8 },
  section:    { fontFamily: FONTS.bold, fontSize: 13, color: colors.textStrong, marginTop: 8, marginBottom: 3 },
  line:       { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 21, color: colors.textStrong },
  toggle:     { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, alignSelf: 'flex-start' },
  madeBtn:     { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.primary },
  madeBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: '#FFFFFF' },
  madeLink:    { marginTop: 8, alignSelf: 'flex-start' },
  madeLinkText: { fontFamily: FONTS.medium, fontSize: 12.5, color: colors.textSubtitle },
  toggleText: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
});
