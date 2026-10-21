// src/components/RecipeFields.js
//
// Campos de uma receita: título, tempo, porções, ingredientes e modo de preparo (um item por
// linha nos dois últimos). Controlado: `value` é o rascunho (ver postTypes.emptyRecipeDraft) e
// `onChange` recebe o rascunho novo. Usado ao criar e ao editar um post de receita.

import React, { useMemo, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { RECIPE_LIMITS } from '../utils/postTypes';
import { FONTS } from '../theme';

export default function RecipeFields({ value, onChange, disabled, style }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const set = useCallback((field) => (text) => onChange({ ...value, [field]: text }), [value, onChange]);

  return (
    <View style={style}>
      <Text style={styles.label}>Título da receita</Text>
      <TextInput
        style={styles.input}
        value={value.title}
        onChangeText={set('title')}
        placeholder="Ex.: Omelete de legumes"
        placeholderTextColor={colors.textSubtitle}
        maxLength={RECIPE_LIMITS.title}
        editable={!disabled}
      />

      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Tempo (minutos)</Text>
          <TextInput
            style={styles.input}
            value={value.time}
            onChangeText={set('time')}
            placeholder="Ex.: 30"
            placeholderTextColor={colors.textSubtitle}
            keyboardType="number-pad"
            maxLength={4}
            editable={!disabled}
          />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Porções</Text>
          <TextInput
            style={styles.input}
            value={value.servings}
            onChangeText={set('servings')}
            placeholder="Ex.: 2"
            placeholderTextColor={colors.textSubtitle}
            keyboardType="number-pad"
            maxLength={3}
            editable={!disabled}
          />
        </View>
      </View>

      <Text style={styles.label}>Ingredientes</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={value.ingredients}
        onChangeText={set('ingredients')}
        placeholder={'Um por linha\n2 ovos\n1 tomate'}
        placeholderTextColor={colors.textSubtitle}
        multiline
        editable={!disabled}
      />

      <Text style={styles.label}>Modo de preparo</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={value.steps}
        onChangeText={set('steps')}
        placeholder={'Um passo por linha\nBata os ovos.\nCozinhe na frigideira.'}
        placeholderTextColor={colors.textSubtitle}
        multiline
        editable={!disabled}
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  label:     { fontFamily: FONTS.medium, fontSize: 13, color: colors.textStrong, marginTop: 12, marginBottom: 6 },
  input:     { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.lightGray, fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong },
  multiline: { minHeight: 110, textAlignVertical: 'top' },
  row:       { flexDirection: 'row', gap: 12 },
  half:      { flex: 1 },
});
