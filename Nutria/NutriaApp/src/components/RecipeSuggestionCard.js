// src/components/RecipeSuggestionCard.js
//
// Cartão de UMA sugestão de refeição (receita) devolvida pela função suggest-meals, em roxo
// Premium. Segue o modelo definido pelo projeto:
//   📝 Nome · ⏱️ tempo · 🍳 dificuldade · 🍽️ rendimento
//   🛒 Ingredientes · 👩‍🍳 Modo de preparo · 💡 Dicas do Chef
// Os emojis ficam FIXOS aqui no código — a IA devolve só os dados, não o texto formatado
// (assim não gasta tokens repetindo emojis e formatação).
//
// Cada sugestão tem um tipo, mostrado como etiqueta no topo:
//   "despensa"  → Com base na sua despensa
//   "rapido"    → Fácil e rápido
//   "capricho"  → No capricho
// Sugestão inativa (active = false, normalmente a "despensa" quando a lista está vazia)
// aparece apagada, com o motivo.
//
// FOTO DO PRATO: ao abrir a receita, o cartão busca uma foto no banco de imagens Pexels (função
// recipe-image, via getRecipeImage). Se não houver foto (ou o Pexels não estiver configurado),
// o cartão aparece normalmente, sem imagem. Os termos do Pexels exigem mostrar o crédito ao
// fotógrafo e um link para o Pexels — por isso a linha "Foto: ... / Pexels" embaixo da imagem.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, Linking, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { getRecipeImage } from '../utils/aiApi';
import { FONTS, SPACING, RADIUS } from '../theme';

const AMBER = '#E08E00';

const TYPE_INFO = {
  despensa: { icon: 'home-outline',     label: 'Com base na sua despensa' },
  rapido:   { icon: 'flash-outline',    label: 'Fácil e rápido' },
  capricho: { icon: 'sparkles-outline', label: 'No capricho' },
};

const DIFFICULTY = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' };

// `showPantryMarks`: só marcamos "não tem na despensa" quando a pessoa JÁ cadastrou
// uma despensa (com a lista vazia, todos os ingredientes seriam marcados — sem sentido).
export default function RecipeSuggestionCard({ suggestion, showPantryMarks }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState(undefined);   // undefined = ainda não buscou; null = sem foto

  const info = TYPE_INFO[suggestion.type] ?? { icon: 'restaurant-outline', label: suggestion.type_label ?? 'Sugestão' };
  const label = suggestion.type_label || info.label;
  const recipe = suggestion.recipe;
  const active = suggestion.active && !!recipe;

  // A foto só é buscada na PRIMEIRA vez que a receita é aberta (poupa a cota do banco de imagens).
  useEffect(() => {
    if (!open || image !== undefined || !active) return undefined;
    let cancelled = false;
    getRecipeImage(recipe.image_search_query || recipe.title).then((result) => {
      if (!cancelled) setImage(result);
    });
    return () => { cancelled = true; };
  }, [open, image, active, recipe]);

  // Sugestão inativa: mostra só a etiqueta e o motivo.
  if (!active) {
    return (
      <View style={[styles.card, styles.cardInactive]}>
        <View style={styles.typeRow}>
          <Ionicons name={info.icon} size={14} color={colors.textSubtitle} />
          <Text style={[styles.typeText, { color: colors.textSubtitle }]}>{label}</Text>
        </View>
        <Text style={styles.inactiveText}>
          {suggestion.inactive_reason || 'Esta sugestão não está disponível agora.'}
        </Text>
      </View>
    );
  }

  const difficulty = DIFFICULTY[recipe.difficulty] ?? recipe.difficulty;

  return (
    <View style={styles.card}>
      <TouchableOpacity
        onPress={() => setOpen((o) => !o)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${recipe.title}. ${open ? 'Recolher' : 'Ver receita'}`}
      >
        <View style={styles.typeRow}>
          <View style={styles.typePill}>
            <Ionicons name={info.icon} size={13} color={P.accent} />
            <Text style={styles.typePillText}>{label}</Text>
          </View>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={P.main} style={{ marginLeft: 'auto' }} />
        </View>

        <Text style={styles.title}>📝 {recipe.title}</Text>
        <Text style={styles.meta}>
          ⏱️ {recipe.prep_time_minutes} min  |  🍳 {difficulty}  |  🍽️ {recipe.servings} {recipe.servings === 1 ? 'porção' : 'porções'}
        </Text>
      </TouchableOpacity>

      {open && (
        <View style={styles.body}>
          {/* Foto do prato (Pexels) */}
          {image === undefined && (
            <View style={styles.imagePlaceholder}>
              <ActivityIndicator color={P.main} />
            </View>
          )}
          {image?.url ? (
            <View style={styles.imageWrap}>
              <Image source={{ uri: image.url }} style={styles.image} resizeMode="cover" accessibilityLabel={image.alt} />
              <Text style={styles.credit}>
                Foto:{' '}
                {image.photographer ? (
                  <Text style={styles.creditLink} onPress={() => image.photographer_url && Linking.openURL(image.photographer_url)}>
                    {image.photographer}
                  </Text>
                ) : 'autor desconhecido'}
                {' / '}
                <Text style={styles.creditLink} onPress={() => Linking.openURL(image.pexels_url || 'https://www.pexels.com')}>
                  Pexels
                </Text>
              </Text>
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>🛒 Ingredientes</Text>
          {(recipe.ingredients ?? []).map((ing, i) => (
            <Text key={i} style={styles.line}>
              • {ing.quantity_and_unit} de {ing.name}
              {showPantryMarks && !ing.available_in_pantry ? (
                <Text style={styles.missing}>  (não tem na despensa)</Text>
              ) : null}
            </Text>
          ))}

          <Text style={styles.sectionTitle}>👩‍🍳 Modo de preparo</Text>
          {(recipe.steps ?? []).map((step, i) => (
            <Text key={i} style={styles.line}>{i + 1}. {step}</Text>
          ))}

          {(recipe.chef_tips ?? []).length > 0 && (
            <>
              <Text style={styles.sectionTitle}>💡 Dicas do Chef</Text>
              {recipe.chef_tips.map((tip, i) => (
                <Text key={i} style={styles.line}>• {tip}</Text>
              ))}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  card:         { borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.lg, padding: SPACING.sm, marginTop: 10, backgroundColor: colors.surface },
  cardInactive: { backgroundColor: P.soft, opacity: 0.85 },

  typeRow:      { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  typePill:     { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: P.deep, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  typePillText: { fontFamily: FONTS.bold, fontSize: 11, color: P.accent, letterSpacing: 0.3 },
  typeText:     { fontFamily: FONTS.bold, fontSize: 11.5, letterSpacing: 0.3 },
  inactiveText: { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19 },

  title:        { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, lineHeight: 21 },
  meta:         { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 4 },

  body:         { marginTop: SPACING.sm, borderTopWidth: 1, borderTopColor: P.border, paddingTop: 10 },
  imagePlaceholder: { height: 150, borderRadius: RADIUS.md, backgroundColor: P.soft, alignItems: 'center', justifyContent: 'center' },
  imageWrap:    { marginBottom: 4 },
  image:        { width: '100%', height: 160, borderRadius: RADIUS.md, backgroundColor: P.soft },
  credit:       { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 4 },
  creditLink:   { color: P.main, textDecorationLine: 'underline' },

  sectionTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: P.mid, marginTop: 12, marginBottom: 4 },
  line:         { fontFamily: FONTS.regular, fontSize: 13.5, color: colors.textStrong, lineHeight: 20, marginBottom: 3 },
  missing:      { fontFamily: FONTS.medium, fontSize: 12, color: AMBER },
});
