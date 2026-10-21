// src/components/RecipeLinkField.js
//
// Campo "Feito com uma receita" (opcional): mostra a receita ligada, com botão para trocar ou remover,
// ou o botão para escolher uma. `value`: { id, title, author } ou null.

import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import RecipePickerModal from './RecipePickerModal';
import { FONTS } from '../theme';

export default function RecipeLinkField({ value, onChange, disabled }) {
  const { colors } = useTheme();
  const { session } = useUser();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <View>
      {value ? (
        <View style={styles.card}>
          <Ionicons name="book-outline" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>{value.title}</Text>
            {!!value.author && <Text style={styles.author}>@{value.author}</Text>}
          </View>
          <TouchableOpacity onPress={() => setPickerOpen(true)} disabled={disabled} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.action}>Trocar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onChange(null)} disabled={disabled} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Remover receita">
            <Ionicons name="close-circle" size={20} color={colors.textSubtitle} />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.pick} onPress={() => setPickerOpen(true)} disabled={disabled} activeOpacity={0.8} accessibilityRole="button">
          <Ionicons name="book-outline" size={16} color={colors.primary} />
          <Text style={styles.pickText}>Escolher receita</Text>
        </TouchableOpacity>
      )}

      <RecipePickerModal
        visible={pickerOpen}
        userId={session?.user?.id}
        onClose={() => setPickerOpen(false)}
        onPick={(r) => { setPickerOpen(false); onChange({ id: r.id, title: r.title, author: r.author }); }}
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.lightGray },
  title:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  author:   { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  action:   { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  pick:     { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary },
  pickText: { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary },
});
