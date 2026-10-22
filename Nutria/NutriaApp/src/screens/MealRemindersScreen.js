// src/screens/MealRemindersScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Ajustes dos lembretes de refeição (Configurações → Notificações): liga/desliga geral e por refeição,
// horário aprendido ou ajustado à mão, horário de silêncio e limite de lembretes por dia.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch, Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { MEAL_TYPES } from '../utils/mealTypes';
import {
  REMINDER_MEALS, DEFAULT_SETTINGS, loadSettings, saveSettings, learnMealTimes, fetchRecentPosts,
  formatMinutes, rescheduleMealReminders,
} from '../utils/mealReminders';
import { FONTS, SPACING, RADIUS } from '../theme';

const STEP = 5;
const wrap = (v) => ((v % 1440) + 1440) % 1440;

// Escolhe um horário com botões de + e − (horas e minutos de 5 em 5)
function TimePickerModal({ visible, title, initial, onCancel, onConfirm, onAuto }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [minutes, setMinutes] = useState(initial ?? 12 * 60);
  useEffect(() => { if (visible) setMinutes(initial ?? 12 * 60); }, [visible, initial]);

  const hour = Math.floor(minutes / 60);
  const min = minutes % 60;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <View style={styles.pickerRow}>
            <View style={styles.pickerCol}>
              <TouchableOpacity onPress={() => setMinutes(m => wrap(m + 60))} hitSlop={10} accessibilityLabel="Mais uma hora">
                <Ionicons name="chevron-up" size={26} color={colors.primary} />
              </TouchableOpacity>
              <Text style={styles.pickerValue}>{String(hour).padStart(2, '0')}</Text>
              <TouchableOpacity onPress={() => setMinutes(m => wrap(m - 60))} hitSlop={10} accessibilityLabel="Menos uma hora">
                <Ionicons name="chevron-down" size={26} color={colors.primary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.pickerValue}>:</Text>
            <View style={styles.pickerCol}>
              <TouchableOpacity onPress={() => setMinutes(m => wrap(m + STEP))} hitSlop={10} accessibilityLabel="Mais minutos">
                <Ionicons name="chevron-up" size={26} color={colors.primary} />
              </TouchableOpacity>
              <Text style={styles.pickerValue}>{String(min).padStart(2, '0')}</Text>
              <TouchableOpacity onPress={() => setMinutes(m => wrap(m - STEP))} hitSlop={10} accessibilityLabel="Menos minutos">
                <Ionicons name="chevron-down" size={26} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => onConfirm(minutes)} activeOpacity={0.85} accessibilityRole="button">
            <Text style={styles.primaryBtnText}>Salvar</Text>
          </TouchableOpacity>
          {onAuto && (
            <TouchableOpacity style={styles.linkBtn} onPress={onAuto} accessibilityRole="button">
              <Text style={styles.linkBtnText}>Usar o horário que o Nutria aprendeu</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.linkBtn} onPress={onCancel} accessibilityRole="button">
            <Text style={[styles.linkBtnText, { color: colors.textSubtitle }]}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function ValueRow({ label, value, onPress, hint, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={[styles.row, isLast && styles.rowLast]} onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {!!hint && <Text style={styles.rowHint}>{hint}</Text>}
      </View>
      <Text style={styles.rowValue}>{value}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} />
    </TouchableOpacity>
  );
}

function MealRow({ meal, cfg, learnedTime, onToggle, onPress, isLast }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const time = cfg.time ?? learnedTime;
  const hint = cfg.time != null ? 'Horário ajustado por você' : learnedTime != null ? 'Horário que você costuma comer' : 'Ainda aprendendo: poste algumas vezes ou escolha o horário';
  return (
    <View style={[styles.row, isLast && styles.rowLast]}>
      <Ionicons name={meal.icon} size={19} color={colors.textStrong} style={{ marginRight: 12 }} />
      <TouchableOpacity style={{ flex: 1 }} onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Horário de ${meal.label}`}>
        <Text style={styles.rowLabel}>{meal.label}{time != null ? `  ·  ${formatMinutes(time)}` : ''}</Text>
        <Text style={styles.rowHint}>{hint}</Text>
      </TouchableOpacity>
      <Switch
        value={cfg.enabled}
        onValueChange={onToggle}
        trackColor={{ false: colors.lightGray, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export default function MealRemindersScreen({ navigation }) {
  const { session } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [learned, setLearned] = useState({});
  const [picker, setPicker] = useState(null);   // { kind: 'meal' | 'quietStart' | 'quietEnd', meal? }

  useEffect(() => {
    if (!userId) return;
    loadSettings(userId).then(setSettings);
    fetchRecentPosts(userId).then(posts => setLearned(learnMealTimes(posts))).catch(() => {});
  }, [userId]);

  const update = useCallback((next) => {
    setSettings(next);
    saveSettings(userId, next)
      .then(() => rescheduleMealReminders(userId))
      .catch(() => {});
  }, [userId]);

  const setMeal = (key, patch) => update({ ...settings, meals: { ...settings.meals, [key]: { ...settings.meals[key], ...patch } } });

  const pickerInitial = picker?.kind === 'meal'
    ? (settings.meals[picker.meal].time ?? learned[picker.meal])
    : picker ? settings[picker.kind] : undefined;
  const pickerTitle = picker?.kind === 'meal'
    ? `Horário do ${MEAL_TYPES.find(m => m.key === picker.meal)?.label?.toLowerCase()}`
    : picker?.kind === 'quietStart' ? 'Silêncio a partir de' : 'Silêncio até';

  const handleConfirm = (minutes) => {
    if (picker.kind === 'meal') setMeal(picker.meal, { time: minutes });
    else update({ ...settings, [picker.kind]: minutes });
    setPicker(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Lembretes de refeição</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Um aviso leve no horário em que você costuma comer, só se você ainda não registrou a refeição. Você pode desligar quando quiser.
        </Text>

        <View style={styles.card}>
          <View style={[styles.row, styles.rowLast]}>
            <Ionicons name="notifications-outline" size={19} color={colors.textStrong} style={{ marginRight: 12 }} />
            <Text style={[styles.rowLabel, { flex: 1 }]}>Lembretes de refeição</Text>
            <Switch
              value={settings.enabled}
              onValueChange={(v) => update({ ...settings, enabled: v })}
              trackColor={{ false: colors.lightGray, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {settings.enabled && (
          <>
            <Text style={styles.section}>REFEIÇÕES</Text>
            <View style={styles.card}>
              {REMINDER_MEALS.map((key, i) => (
                <MealRow
                  key={key}
                  meal={MEAL_TYPES.find(m => m.key === key)}
                  cfg={settings.meals[key]}
                  learnedTime={learned[key]}
                  onToggle={(v) => setMeal(key, { enabled: v })}
                  onPress={() => setPicker({ kind: 'meal', meal: key })}
                  isLast={i === REMINDER_MEALS.length - 1}
                />
              ))}
            </View>

            <Text style={styles.section}>SILÊNCIO E LIMITE</Text>
            <View style={styles.card}>
              <ValueRow label="Silêncio a partir de" value={formatMinutes(settings.quietStart)} onPress={() => setPicker({ kind: 'quietStart' })} />
              <ValueRow label="Silêncio até" value={formatMinutes(settings.quietEnd)} onPress={() => setPicker({ kind: 'quietEnd' })} />
              <View style={[styles.row, styles.rowLast]}>
                <Text style={[styles.rowLabel, { flex: 1 }]}>Máximo de lembretes por dia</Text>
                <TouchableOpacity onPress={() => update({ ...settings, maxPerDay: Math.max(1, settings.maxPerDay - 1) })} hitSlop={10} accessibilityLabel="Menos um lembrete por dia">
                  <Ionicons name="remove-circle-outline" size={26} color={colors.primary} />
                </TouchableOpacity>
                <Text style={styles.stepValue}>{settings.maxPerDay}</Text>
                <TouchableOpacity onPress={() => update({ ...settings, maxPerDay: Math.min(4, settings.maxPerDay + 1) })} hitSlop={10} accessibilityLabel="Mais um lembrete por dia">
                  <Ionicons name="add-circle-outline" size={26} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.footnote}>Os horários seguem o relógio do seu celular. Os lembretes são agendados no aparelho e se atualizam sempre que você abre o app ou posta.</Text>
          </>
        )}
      </ScrollView>

      <TimePickerModal
        visible={!!picker}
        title={pickerTitle}
        initial={pickerInitial}
        onCancel={() => setPicker(null)}
        onConfirm={handleConfirm}
        onAuto={picker?.kind === 'meal' && settings.meals[picker.meal].time != null
          ? () => { setMeal(picker.meal, { time: null }); setPicker(null); }
          : undefined}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  content:     { padding: SPACING.md, paddingBottom: 40 },
  intro:       { fontFamily: FONTS.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSubtitle, marginBottom: 16 },
  section:     { fontFamily: FONTS.bold, fontSize: 12, letterSpacing: 0.6, color: colors.textSubtitle, marginTop: 20, marginBottom: 8 },
  card:        { backgroundColor: colors.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row:         { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLast:     { borderBottomWidth: 0 },
  rowLabel:    { fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong },
  rowHint:     { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 16, color: colors.textSubtitle, marginTop: 2 },
  rowValue:    { fontFamily: FONTS.bold, fontSize: 15, color: colors.primary, marginRight: 6 },
  stepValue:   { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, minWidth: 28, textAlign: 'center' },
  footnote:    { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: colors.textSubtitle, marginTop: 12 },
  backdrop:    { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet:       { width: 300, borderRadius: 20, padding: 20, backgroundColor: colors.surface, alignItems: 'center' },
  sheetTitle:  { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  pickerRow:   { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 18 },
  pickerCol:   { alignItems: 'center', gap: 6 },
  pickerValue: { fontFamily: FONTS.bold, fontSize: 40, color: colors.textStrong, minWidth: 28, textAlign: 'center' },
  primaryBtn:  { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primary },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  linkBtn:     { paddingVertical: 10 },
  linkBtnText: { fontFamily: FONTS.medium, fontSize: 13.5, color: colors.primary },
});
