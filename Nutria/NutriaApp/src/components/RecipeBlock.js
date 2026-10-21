// src/components/RecipeBlock.js
//
// Receita de um post de receita: título, tempo e porções sempre visíveis; ingredientes e modo
// de preparo aparecem ao tocar em "Ver receita" (fechados, o feed fica leve).

import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { formatMinutes, formatServings } from '../utils/postTypes';
import { FONTS } from '../theme';

export default function RecipeBlock({ recipe, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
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
  toggleText: { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
});
