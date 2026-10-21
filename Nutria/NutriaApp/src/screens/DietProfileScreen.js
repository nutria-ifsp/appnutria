// src/screens/DietProfileScreen.js
//
// Perfil alimentar: dietas e restrições (viram selos no perfil público) e alergias (privadas).
// Etapa opcional do onboarding (params.onboarding) e tela de Configurações. Dá para editar ou
// apagar tudo a qualquer momento.
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View, Text, TextInput, ScrollView, TouchableOpacity, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import DietChips from '../components/DietChips';
import {
  normalizeDiets, normalizeAllergy, fetchAllergies, saveAllergies, deleteAllergies,
  MAX_ALLERGIES, MAX_ALLERGY_LENGTH,
} from '../utils/diets';
import { FONTS, SPACING, RADIUS } from '../theme';

export default function DietProfileScreen({ navigation, route }) {
  const { onboarding = false, next } = route.params ?? {};
  const { profile, session, updateProfile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [diets,     setDiets]     = useState(() => normalizeDiets(profile?.diets));
  const [allergies, setAllergies] = useState([]);
  const [draft,     setDraft]     = useState('');
  const [loading,   setLoading]   = useState(true);
  const [saving,    setSaving]    = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAllergies(userId).then((list) => { if (alive) { setAllergies(list); setLoading(false); } })
      .catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [userId]);

  const addAllergy = useCallback(() => {
    const text = normalizeAllergy(draft);
    if (!text) return;
    if (allergies.some(a => a.toLowerCase() === text.toLowerCase())) { setDraft(''); return; }
    if (allergies.length >= MAX_ALLERGIES) {
      Alert.alert('Limite de alergias', `Você pode listar até ${MAX_ALLERGIES} alergias.`);
      return;
    }
    setAllergies(prev => [...prev, text]);
    setDraft('');
  }, [draft, allergies]);

  const removeAllergy = useCallback((text) => {
    setAllergies(prev => prev.filter(a => a !== text));
  }, []);

  const goNext = useCallback(() => {
    if (onboarding) navigation.navigate('ProfilePic', next ?? {});
    else navigation.goBack();
  }, [onboarding, navigation, next]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    // O que está digitado e não foi adicionado também conta
    const pending = normalizeAllergy(draft);
    const finalAllergies = pending && !allergies.some(a => a.toLowerCase() === pending.toLowerCase())
      ? [...allergies, pending].slice(0, MAX_ALLERGIES)
      : allergies;

    const { error } = await updateProfile({ diets });
    const allergyError = error ? null : await saveAllergies(userId, finalAllergies);
    setSaving(false);
    if (error || allergyError) {
      Alert.alert('Não foi possível salvar', 'Tente novamente em instantes.');
      return;
    }
    goNext();
  }, [saving, draft, allergies, diets, updateProfile, userId, goNext]);

  const handleDelete = useCallback(() => {
    Alert.alert(
      'Apagar informações alimentares',
      'Isso remove suas dietas, restrições e alergias do app. Você pode informar de novo quando quiser.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar', style: 'destructive',
          onPress: async () => {
            setSaving(true);
            const { error } = await updateProfile({ diets: [] });
            const allergyError = error ? null : await deleteAllergies(userId);
            setSaving(false);
            if (error || allergyError) {
              Alert.alert('Não foi possível apagar', 'Tente novamente em instantes.');
              return;
            }
            setDiets([]); setAllergies([]); setDraft('');
          },
        },
      ]
    );
  }, [updateProfile, userId]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        {onboarding ? <View style={{ width: 24 }} /> : (
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Voltar">
            <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
          </TouchableOpacity>
        )}
        <Text style={styles.headerTitle}>Perfil alimentar</Text>
        {onboarding ? (
          <TouchableOpacity onPress={goNext} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button">
            <Text style={styles.skip}>Pular</Text>
          </TouchableOpacity>
        ) : <View style={{ width: 24 }} />}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.intro}>
            {onboarding ? 'Etapa opcional. ' : ''}Conte como você come para ver conteúdo que combina com você. Dá para editar ou apagar tudo quando quiser, em Configurações.
          </Text>

          <Text style={styles.section}>Dietas e restrições</Text>
          <Text style={styles.sectionHint}>Aparecem como selos no seu perfil público.</Text>
          <DietChips value={diets} onChange={setDiets} profile style={{ marginTop: 10 }} />

          <Text style={[styles.section, { marginTop: 24 }]}>Alergias</Text>
          <View style={styles.privateRow}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.textSubtitle} />
            <Text style={styles.sectionHint}>Só você vê. Ficam guardadas de forma privada.</Text>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 14 }} />
          ) : (
            <>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={addAllergy}
                  placeholder="Ex.: amendoim, camarão..."
                  placeholderTextColor={colors.textSubtitle}
                  maxLength={MAX_ALLERGY_LENGTH}
                  returnKeyType="done"
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={[styles.addBtn, !normalizeAllergy(draft) && styles.addBtnDisabled]}
                  onPress={addAllergy}
                  disabled={!normalizeAllergy(draft)}
                  accessibilityRole="button"
                  accessibilityLabel="Adicionar alergia"
                >
                  <Ionicons name="add" size={22} color="#FFF" />
                </TouchableOpacity>
              </View>

              {allergies.length > 0 && (
                <View style={styles.tagWrap}>
                  {allergies.map((a) => (
                    <View key={a} style={styles.tag}>
                      <Text style={styles.tagText}>{a}</Text>
                      <TouchableOpacity onPress={() => removeAllergy(a)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel={`Remover ${a}`}>
                        <Ionicons name="close-circle" size={16} color={colors.textSubtitle} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          <Text style={styles.disclaimer}>
            O Nutria não substitui orientação de médico ou nutricionista. Dieta e alergia são informadas por você e não são verificadas.
          </Text>

          <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving} activeOpacity={0.85} accessibilityRole="button">
            {saving
              ? <ActivityIndicator color="#FFF" />
              : <Text style={styles.saveText}>{onboarding ? 'Continuar' : 'Salvar'}</Text>}
          </TouchableOpacity>

          {!onboarding && (diets.length > 0 || allergies.length > 0) && (
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={saving} activeOpacity={0.7} accessibilityRole="button">
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={styles.deleteText}>Apagar minhas informações alimentares</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:         { flex: 1, backgroundColor: colors.background },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle:  { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  skip:         { fontFamily: FONTS.bold, fontSize: 14, color: colors.primary },
  content:      { padding: SPACING.md, paddingBottom: 40 },
  intro:        { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20, color: colors.textSubtitle, marginBottom: 20 },
  section:      { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  sectionHint:  { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 2 },
  privateRow:   { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  inputRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  input:        { flex: 1, height: 44, paddingHorizontal: 14, borderRadius: RADIUS.md ?? 12, backgroundColor: colors.lightGray, fontFamily: FONTS.regular, fontSize: 15, color: colors.textStrong },
  addBtn:       { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  addBtnDisabled: { opacity: 0.4 },
  tagWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  tag:          { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 12, paddingRight: 8, borderRadius: 16, backgroundColor: colors.lightGray },
  tagText:      { fontFamily: FONTS.medium, fontSize: 13, color: colors.textStrong },
  disclaimer:   { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: colors.textSubtitle, marginTop: 24 },
  saveBtn:      { marginTop: 20, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  saveText:     { fontFamily: FONTS.bold, fontSize: 16, color: '#FFFFFF' },
  deleteBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, paddingVertical: 10 },
  deleteText:   { fontFamily: FONTS.bold, fontSize: 14, color: colors.danger },
});
