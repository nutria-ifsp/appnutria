// src/components/RecipeModal.js
//
// Receita completa (ingredientes e modo de preparo). Enquanto a meta da semana não fecha, o
// modo de preparo fica "trancado": só aparece depois que a receita é conquistada.

import React, { useMemo } from 'react';
import { Modal, View, Text, ScrollView, TouchableOpacity, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme';

export default function RecipeModal({ recipe, unlocked, onClose }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!recipe) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.emoji}>{recipe.emoji}</Text>
            <Text style={styles.title}>{recipe.name}</Text>
            <View style={styles.meta}>
              <Ionicons name="time-outline" size={14} color={colors.textSubtitle} />
              <Text style={styles.metaText}>{recipe.time}</Text>
              <Ionicons name="people-outline" size={14} color={colors.textSubtitle} style={{ marginLeft: 10 }} />
              <Text style={styles.metaText}>{recipe.servings}</Text>
            </View>

            <Text style={styles.section}>Ingredientes</Text>
            {recipe.ingredients.map((ing) => (
              <Text key={ing} style={styles.item}>•  {ing}</Text>
            ))}

            <Text style={styles.section}>Modo de preparo</Text>
            {unlocked ? (
              recipe.steps.map((step, i) => (
                <Text key={step} style={styles.item}>{i + 1}.  {step}</Text>
              ))
            ) : (
              <View style={styles.locked}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.textSubtitle} />
                <Text style={styles.lockedText}>Complete a meta da semana para liberar o modo de preparo.</Text>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.button} onPress={onClose} activeOpacity={0.8} accessibilityRole="button">
            <Text style={styles.buttonText}>Fechar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop:   { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:      { maxHeight: '85%', backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 24 },
  handle:     { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 12 },
  emoji:      { fontSize: 44, textAlign: 'center' },
  title:      { fontFamily: FONTS.bold, fontSize: 19, color: colors.textStrong, textAlign: 'center', marginTop: 4 },
  meta:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 6 },
  metaText:   { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle },
  section:    { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, marginTop: 18, marginBottom: 6 },
  item:       { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 22, color: colors.textStrong },
  locked:     { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.lightGray },
  lockedText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18, color: colors.textSubtitle },
  button:     { marginTop: 14, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primary },
  buttonText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
});
