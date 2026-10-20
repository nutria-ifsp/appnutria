// src/components/RecipeBook.js
//
// Livro de receitas: duas páginas lado a lado. Na esquerda, o índice com as semanas concluídas;
// na direita, a página da receita escolhida, com a meta daquela semana, a arte da receita e o
// modo de preparo.
//
// Arte das receitas: quando a equipe tiver a imagem de uma receita, é só pôr o arquivo em
// assets/recipes/ e acrescentar `image: require('../../assets/recipes/<id>.png')` à receita em
// src/utils/recipes.js. Sem imagem, a página mostra um espaço reservado com o emoji.

import React, { useMemo, useState } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getGoalType } from '../utils/weeklyGoals';
import { getRecipe, recipeForWeek } from '../utils/recipes';
import { FONTS, SPACING } from '../theme';

const BOOK_HEIGHT = 500;

// "2026-10-19" → "19/10/2026" e "19/10"
const fullDate = (key) => key.split('-').reverse().join('/');
const shortDate = (key) => fullDate(key).slice(0, 5);

// Cores de papel: fixas, para o livro parecer um livro também no modo escuro
const paper = (isDark) => (isDark
  ? { page: '#2A251E', pageAlt: '#312B23', line: '#4A4033', ink: '#EDE3D0', inkSoft: '#B8AB94', spine: '#1B1712' }
  : { page: '#FBF4E6', pageAlt: '#F3E9D2', line: '#E3D4B4', ink: '#3B2F22', inkSoft: '#8A7A62', spine: '#CDB98F' });

export default function RecipeBook({ results }) {
  const { colors, isDark } = useTheme();
  const p = useMemo(() => paper(isDark), [isDark]);
  const styles = useMemo(() => makeStyles(colors, p), [colors, p]);
  const [selectedKey, setSelectedKey] = useState(null);

  const selected = results.find(r => r.week_start === selectedKey) ?? results[0] ?? null;
  const recipe = selected ? (getRecipe(selected.recipe_id) ?? recipeForWeek(selected.week_start)) : null;
  const goal = selected ? getGoalType(selected.goal) : null;

  return (
    <View style={styles.book}>
      {/* ── Página da esquerda: índice ───────────────────────────────── */}
      <View style={[styles.page, styles.pageLeft]}>
        <View style={styles.indexHeader}>
          <Ionicons name="book-outline" size={15} color={p.inkSoft} />
          <Text style={styles.indexTitle}>Receitas</Text>
        </View>
        {results.length === 0 ? (
          <Text style={styles.indexEmpty}>As semanas concluídas aparecem aqui.</Text>
        ) : (
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {results.map((r) => {
              const rec = getRecipe(r.recipe_id) ?? recipeForWeek(r.week_start);
              const on = r.week_start === selected?.week_start;
              return (
                <TouchableOpacity
                  key={r.week_start}
                  style={[styles.entry, on && styles.entryOn]}
                  onPress={() => setSelectedKey(r.week_start)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={styles.entryDate}>{shortDate(r.week_start)}</Text>
                  <Text style={[styles.entryName, on && styles.entryNameOn]} numberOfLines={2}>{rec.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={styles.spine} />

      {/* ── Página da direita: a receita ─────────────────────────────── */}
      <View style={[styles.page, styles.pageRight]}>
        {!selected ? (
          <View style={styles.blank}>
            <Ionicons name="restaurant-outline" size={28} color={p.inkSoft} />
            <Text style={styles.blankText}>
              Cada semana de meta concluída vira uma página deste livro. A primeira pode ser a desta semana!
            </Text>
          </View>
        ) : (
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 6 }}>
            <Text style={styles.weekTitle}>Meta da semana de {fullDate(selected.week_start)}</Text>
            <View style={styles.goalRow}>
              <Ionicons name="checkmark-circle" size={14} color="#379A51" />
              <Text style={styles.goalText}>{goal.title}: {goal.doneText}</Text>
            </View>

            {recipe.image ? (
              <Image source={recipe.image} style={styles.art} resizeMode="cover" />
            ) : (
              <View style={[styles.art, styles.artPlaceholder]}>
                <Text style={styles.artEmoji}>{recipe.emoji}</Text>
              </View>
            )}

            <Text style={styles.recipeName}>{recipe.name}</Text>
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={13} color={p.inkSoft} />
              <Text style={styles.metaText}>{recipe.time}</Text>
              <Ionicons name="people-outline" size={13} color={p.inkSoft} style={{ marginLeft: 8 }} />
              <Text style={styles.metaText}>{recipe.servings}</Text>
            </View>

            <Text style={styles.section}>Ingredientes</Text>
            {recipe.ingredients.map(ing => <Text key={ing} style={styles.line}>•  {ing}</Text>)}

            <Text style={styles.section}>Modo de preparo</Text>
            {recipe.steps.map((step, i) => <Text key={step} style={styles.line}>{i + 1}.  {step}</Text>)}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors, p) => StyleSheet.create({
  book:         { flexDirection: 'row', height: BOOK_HEIGHT, marginHorizontal: SPACING.md, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: p.line, backgroundColor: p.page, elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  page:         { paddingVertical: 14 },
  pageLeft:     { flex: 0.8, paddingLeft: 10, paddingRight: 6, backgroundColor: p.pageAlt },
  pageRight:    { flex: 1.5, paddingLeft: 12, paddingRight: 12, backgroundColor: p.page },
  spine:        { width: 5, backgroundColor: p.spine },
  indexHeader:  { flexDirection: 'row', alignItems: 'center', gap: 5, paddingBottom: 8, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: p.line },
  indexTitle:   { fontFamily: FONTS.bold, fontSize: 12, letterSpacing: 0.4, color: p.inkSoft, textTransform: 'uppercase' },
  indexEmpty:   { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: p.inkSoft },
  entry:        { paddingVertical: 8, paddingLeft: 8, paddingRight: 4, borderLeftWidth: 3, borderLeftColor: 'transparent', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
  entryOn:      { borderLeftColor: colors.primary, backgroundColor: p.page },
  entryDate:    { fontFamily: FONTS.bold, fontSize: 11, color: p.inkSoft },
  entryName:    { fontFamily: FONTS.medium, fontSize: 12.5, lineHeight: 16, color: p.ink, marginTop: 1 },
  entryNameOn:  { fontFamily: FONTS.bold },
  blank:        { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 8 },
  blankText:    { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19, color: p.inkSoft, textAlign: 'center' },
  weekTitle:    { fontFamily: FONTS.bold, fontSize: 14, color: p.ink },
  goalRow:      { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 4 },
  goalText:     { flex: 1, fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: p.inkSoft },
  art:          { width: '100%', height: 130, borderRadius: 10, marginTop: 12 },
  artPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: p.pageAlt, borderWidth: 1, borderColor: p.line, borderStyle: 'dashed' },
  artEmoji:     { fontSize: 46 },
  recipeName:   { fontFamily: FONTS.bold, fontSize: 16, color: p.ink, marginTop: 12 },
  metaRow:      { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaText:     { fontFamily: FONTS.regular, fontSize: 12, color: p.inkSoft },
  section:      { fontFamily: FONTS.bold, fontSize: 13, color: p.ink, marginTop: 14, marginBottom: 4 },
  line:         { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 20, color: p.ink },
});
