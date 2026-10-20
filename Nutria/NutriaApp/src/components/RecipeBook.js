// src/components/RecipeBook.js
//
// Livro de receitas aberto, com duas páginas do mesmo tamanho. As receitas conquistadas ficam
// espalhadas pelas páginas como badges; tocar numa badge vira a página e mostra a receita com a
// meta daquela semana, a arte e o modo de preparo, com um botão para voltar. Passou de uma
// página dupla de badges, as setas nos cantos viram para as próximas.
//
// Arte das receitas: quando a equipe tiver a imagem de uma receita, é só pôr o arquivo em
// assets/recipes/ e acrescentar `image: require('../../assets/recipes/<id>.png')` à receita em
// src/utils/recipes.js. Sem imagem, a página mostra um espaço reservado com o emoji.

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, Animated, Easing, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getGoalType } from '../utils/weeklyGoals';
import { getRecipe, recipeForWeek } from '../utils/recipes';
import { FONTS, SPACING } from '../theme';

const PER_PAGE = 6;                 // 2 colunas x 3 linhas por página
const CELL_H = 112;                 // altura de cada badge com nome e data
const PAGE_PAD = 14;
const ARROWS_H = 24;                // faixa das setas, só quando há mais de uma página dupla
const BADGE = 64;
const GOLD = '#D9A441';

// "2026-10-19" → "19/10/2026" e "19/10"
const fullDate = (key) => key.split('-').reverse().join('/');
const shortDate = (key) => fullDate(key).slice(0, 5);

// Cores de papel fixas, para o livro parecer um livro também no modo escuro
const paper = (isDark) => (isDark
  ? { page: '#2A251E', pageAlt: '#3A332A', line: '#4A4033', ink: '#EDE3D0', inkSoft: '#B8AB94', spine: '#1B1712' }
  : { page: '#FBF4E6', pageAlt: '#F0E3C6', line: '#E3D4B4', ink: '#3B2F22', inkSoft: '#8A7A62', spine: '#CDB98F' });

// Badge de uma receita conquistada (ou um espaço vazio, esperando a próxima semana)
function Badge({ result, onPress, p, styles }) {
  if (!result) {
    return (
      <View style={styles.badgeCell}>
        <View style={[styles.badge, styles.badgeEmpty]}>
          <Ionicons name="lock-closed-outline" size={20} color={p.inkSoft + '88'} />
        </View>
      </View>
    );
  }
  const recipe = getRecipe(result.recipe_id) ?? recipeForWeek(result.week_start);
  return (
    <TouchableOpacity
      style={styles.badgeCell}
      onPress={() => onPress(result.week_start)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Receita ${recipe.name}, semana de ${fullDate(result.week_start)}`}
    >
      <View style={styles.badge}>
        <Text style={styles.badgeEmoji}>{recipe.emoji}</Text>
      </View>
      <Text style={styles.badgeName} numberOfLines={2}>{recipe.name}</Text>
      <Text style={styles.badgeDate}>{shortDate(result.week_start)}</Text>
    </TouchableOpacity>
  );
}

// openRequest: { key, nonce } — pede para abrir a receita da semana `key` (a tela rola até o livro antes).
// onScrollLock(true/false): avisa quando o dedo está rolando a receita, para a tela de fora não rolar junto.
export default function RecipeBook({ results, openRequest, onScrollLock }) {
  const { colors, isDark } = useTheme();
  const p = useMemo(() => paper(isDark), [isDark]);
  const styles = useMemo(() => makeStyles(colors, p), [colors, p]);

  const [spread, setSpread] = useState(0);            // par de páginas de badges
  const [openKey, setOpenKey] = useState(null);       // semana aberta (null = índice de badges)
  const [pageW, setPageW] = useState(0);
  const flip = useRef(new Animated.Value(1)).current; // largura da página da direita durante a virada

  // Vira a página da direita: fecha até a lombada, troca o conteúdo e abre de novo
  const turn = useCallback((apply) => {
    Animated.timing(flip, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      apply();
      Animated.timing(flip, { toValue: 1, duration: 230, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  }, [flip]);

  const opened = results.find(r => r.week_start === openKey) ?? null;
  const spreads = Math.max(1, Math.ceil(results.length / (PER_PAGE * 2)));
  const bookHeight = PER_PAGE / 2 * CELL_H + PAGE_PAD * 2 + (spreads > 1 ? ARROWS_H : 0);

  // Pedido de fora ("Receita da semana" concluída): vai para a página dupla da receita e abre
  const handled = useRef(null);
  useEffect(() => {
    if (!openRequest || handled.current === openRequest.nonce) return;
    const idx = results.findIndex(r => r.week_start === openRequest.key);
    if (idx < 0) return;                       // ainda não chegou da estante; tenta de novo quando chegar
    handled.current = openRequest.nonce;
    setSpread(Math.floor(idx / (PER_PAGE * 2)));
    turn(() => setOpenKey(openRequest.key));
  }, [openRequest, results, turn]);
  const base = spread * PER_PAGE * 2;
  const leftSlots = Array.from({ length: PER_PAGE }, (_, i) => results[base + i] ?? null);
  const rightSlots = Array.from({ length: PER_PAGE }, (_, i) => results[base + PER_PAGE + i] ?? null);

  const recipe = opened ? (getRecipe(opened.recipe_id) ?? recipeForWeek(opened.week_start)) : null;
  const goal = opened ? getGoalType(opened.goal) : null;

  const rightStyle = [
    styles.page,
    styles.pageRight,
    { transform: [
      { translateX: flip.interpolate({ inputRange: [0, 1], outputRange: [-pageW / 2, 0] }) },
      { scaleX: flip },
    ] },
  ];

  return (
    <View style={[styles.book, { height: bookHeight }]}>
      {/* ── Página da esquerda ───────────────────────────────────────── */}
      <View style={[styles.page, styles.pageLeft]} onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
        {opened ? (
          <>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => turn(() => setOpenKey(null))}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Voltar ao livro"
            >
              <Ionicons name="chevron-back" size={16} color={colors.primary} />
              <Text style={styles.backText}>Voltar</Text>
            </TouchableOpacity>
            <Text style={styles.weekTitle}>Meta da semana de {fullDate(opened.week_start)}</Text>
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
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="people-outline" size={13} color={p.inkSoft} />
              <Text style={styles.metaText}>{recipe.servings}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.grid}>
              {leftSlots.map((r, i) => <Badge key={r?.week_start ?? `l${i}`} result={r} p={p} styles={styles} onPress={(k) => turn(() => setOpenKey(k))} />)}
            </View>
            {spreads > 1 && <View style={styles.footer}>
              {spread > 0 && (
                <TouchableOpacity onPress={() => turn(() => setSpread(s => s - 1))} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Página anterior">
                  <Ionicons name="chevron-back" size={20} color={p.inkSoft} />
                </TouchableOpacity>
              )}
            </View>}
          </>
        )}
      </View>

      <View style={styles.spine} />

      {/* ── Página da direita (vira) ─────────────────────────────────── */}
      <Animated.View style={rightStyle}>
        {opened ? (
          <>
            <ScrollView
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 6 }}
              // Trava a tela de fora ao encostar e só solta quando o dedo sai. O Android cancela o toque
              // para o JS assim que a rolagem nativa começa, então soltar no cancelamento fazia a tela
              // de fora assumir o mesmo gesto ao chegar no fim da receita.
              onTouchStart={() => onScrollLock?.(true)}
              onTouchEnd={() => onScrollLock?.(false)}
              onScrollEndDrag={() => onScrollLock?.(false)}
              onMomentumScrollEnd={() => onScrollLock?.(false)}
            >
              <Text style={styles.section}>Ingredientes</Text>
              {recipe.ingredients.map(ing => <Text key={ing} style={styles.line}>•  {ing}</Text>)}
              <Text style={styles.section}>Modo de preparo</Text>
              {recipe.steps.map((step, i) => <Text key={step} style={styles.line}>{i + 1}.  {step}</Text>)}
            </ScrollView>
          </>
        ) : (
          <>
            <View style={styles.grid}>
              {rightSlots.map((r, i) => <Badge key={r?.week_start ?? `r${i}`} result={r} p={p} styles={styles} onPress={(k) => turn(() => setOpenKey(k))} />)}
            </View>
            {spreads > 1 && <View style={[styles.footer, { justifyContent: 'flex-end' }]}>
              {spread < spreads - 1 && (
                <TouchableOpacity onPress={() => turn(() => setSpread(s => s + 1))} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Próxima página">
                  <Ionicons name="chevron-forward" size={20} color={p.inkSoft} />
                </TouchableOpacity>
              )}
            </View>}
          </>
        )}
      </Animated.View>
    </View>
  );
}

const makeStyles = (colors, p) => StyleSheet.create({
  book:         { flexDirection: 'row', marginHorizontal: SPACING.md, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: p.line, backgroundColor: p.page, elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  page:         { flex: 1, paddingVertical: PAGE_PAD, paddingHorizontal: 12, backgroundColor: p.page },
  pageLeft:     {},
  pageRight:    {},
  spine:        { width: 5, backgroundColor: p.spine },
  grid:         { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  badgeCell:    { width: '50%', height: CELL_H, alignItems: 'center', paddingTop: 2 },
  badge:        { width: BADGE, height: BADGE, borderRadius: BADGE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: p.pageAlt, borderWidth: 3, borderColor: GOLD },
  badgeEmpty:   { borderColor: p.line, borderStyle: 'dashed', backgroundColor: 'transparent' },
  badgeEmoji:   { fontSize: 30 },
  badgeName:    { fontFamily: FONTS.medium, fontSize: 11, lineHeight: 14, color: p.ink, textAlign: 'center', marginTop: 5 },
  badgeDate:    { fontFamily: FONTS.regular, fontSize: 10.5, color: p.inkSoft, marginTop: 1 },
  footer:       { height: ARROWS_H, flexDirection: 'row', alignItems: 'center' },
  weekTitle:    { fontFamily: FONTS.bold, fontSize: 13.5, lineHeight: 18, color: p.ink },
  goalRow:      { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 4 },
  goalText:     { flex: 1, fontFamily: FONTS.regular, fontSize: 12, lineHeight: 16, color: p.inkSoft },
  art:          { width: '100%', height: 100, borderRadius: 10, marginTop: 12 },
  artPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: p.pageAlt, borderWidth: 1, borderColor: p.line, borderStyle: 'dashed' },
  artEmoji:     { fontSize: 44 },
  recipeName:   { fontFamily: FONTS.bold, fontSize: 15, lineHeight: 19, color: p.ink, marginTop: 12 },
  metaRow:      { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaText:     { fontFamily: FONTS.regular, fontSize: 12, color: p.inkSoft },
  backBtn:      { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 2, marginBottom: 6 },
  backText:     { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  section:      { fontFamily: FONTS.bold, fontSize: 13, color: p.ink, marginTop: 6, marginBottom: 4 },
  line:         { fontFamily: FONTS.regular, fontSize: 12.5, lineHeight: 19, color: p.ink },
});
