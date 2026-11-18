// src/screens/PantryScreen.js
//
// "Minha despensa": lista de alimentos que a pessoa tem em casa. As sugestões de
// refeição (aba Sugestões) usam esta lista como ingredientes disponíveis.
//
// Três formas de adicionar:
//   1. FOTO da geladeira/despensa → função analyze-pantry-photo (identifica alimentos e
//      quantidades, categoriza e JÁ SALVA os itens);
//   2. TEXTO livre ("2kg de arroz, 1 dúzia de ovos") → função parse-pantry-text
//      (separa, categoriza e salva);
//   3. FORMULÁRIO manual (nome + quantidade) → também passa pela parse-pantry-text,
//      para o item receber categoria e validade típica.
//
// Editar e remover itens são operações DIRETAS na tabela pantry_items (sem função de IA):
// a RLS da tabela garante que cada pessoa só mexe nos próprios itens.
//
// Alertas: item vencido / vencendo / "parado há muito tempo" (veja utils/pantry.js) e um
// aviso quando a lista inteira está sem atualização há mais de 30 dias.

import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, RefreshControl,
  ActivityIndicator, StyleSheet, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../supabase';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { hasPremiumAccess } from '../utils/premium';
import { uriToBase64 } from '../utils/uploads';
import { analyzePantryPhoto, parsePantryText } from '../utils/aiApi';
import {
  CATEGORY_INFO, CATEGORY_ORDER, categoryOf, getFreshness,
  daysSinceLastUpdate, LIST_STALE_AFTER_DAYS,
} from '../utils/pantry';
import { FONTS, SPACING, RADIUS } from '../theme';

const AMBER = '#E08E00';

export default function PantryScreen({ navigation }) {
  const { session, profile } = useUser();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const userId = session?.user?.id;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyMsg, setBusyMsg] = useState(null);      // texto do carregamento (ou null)

  const [mode, setMode] = useState(null);            // null | 'text' | 'manual'
  const [freeText, setFreeText] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState('');

  const [editingId, setEditingId] = useState(null);  // id do item em edição
  const [draft, setDraft] = useState({ name: '', qty: '', exp: '' });

  // ── Carregar a lista ───────────────────────────────────────────────────────
  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('pantry_items')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });
    if (error) {
      Alert.alert('Não foi possível carregar a despensa', error.message);
      return;
    }
    setItems(data ?? []);
  }, [userId]);

  // Recarrega sempre que a tela ganha foco
  useFocusEffect(useCallback(() => {
    load().finally(() => setLoading(false));
  }, [load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // ── Adicionar por FOTO ─────────────────────────────────────────────────────
  const sendPhoto = useCallback(async (uri) => {
    setBusyMsg('Analisando a foto da sua despensa…');
    try {
      const base64 = await uriToBase64(uri);
      const result = await analyzePantryPhoto(base64, 'image/jpeg');
      await load();
      const n = result?.items?.length ?? 0;
      Alert.alert(
        n > 0 ? `${n} ${n === 1 ? 'item adicionado' : 'itens adicionados'}` : 'Nenhum item identificado',
        n > 0
          ? 'Confira a lista: se algo estiver errado, toque no lápis para corrigir ou na lixeira para remover.'
          : 'Tente uma foto com os alimentos bem visíveis.',
      );
    } catch (e) {
      Alert.alert('Não foi possível analisar a foto', e.message);
    } finally {
      setBusyMsg(null);
    }
  }, [load]);

  const pickFromCamera = useCallback(async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos da câmera.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.4 });
    if (!result.canceled) sendPhoto(result.assets[0].uri);
  }, [sendPhoto]);

  const pickFromGallery = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos acessar sua galeria.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.4 });
    if (!result.canceled) sendPhoto(result.assets[0].uri);
  }, [sendPhoto]);

  const handlePhoto = useCallback(() => {
    Alert.alert('Foto da despensa', 'Como você quer enviar a foto?', [
      { text: 'Câmera', onPress: pickFromCamera },
      { text: 'Galeria', onPress: pickFromGallery },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }, [pickFromCamera, pickFromGallery]);

  // ── Adicionar por TEXTO / FORMULÁRIO ───────────────────────────────────────
  const sendText = useCallback(async (text, source) => {
    setBusyMsg('Organizando seus alimentos…');
    try {
      const result = await parsePantryText(text, source);
      await load();
      const bad = result?.unrecognized ?? [];
      if (bad.length > 0) {
        Alert.alert(
          'Alguns itens não foram reconhecidos',
          bad.map((b) => `• ${b.name}${b.unrecognized_reason ? ` — ${b.unrecognized_reason}` : ''}`).join('\n'),
        );
      }
      return (result?.items?.length ?? 0) > 0 || bad.length === 0;
    } catch (e) {
      Alert.alert('Não foi possível adicionar', e.message);
      return false;
    } finally {
      setBusyMsg(null);
    }
  }, [load]);

  const submitFreeText = useCallback(async () => {
    if (!freeText.trim()) return;
    const ok = await sendText(freeText.trim(), 'texto');
    if (ok) { setFreeText(''); setMode(null); }
  }, [freeText, sendText]);

  const submitManual = useCallback(async () => {
    const name = manualName.trim();
    if (!name) { Alert.alert('Nome do alimento', 'Digite o nome do alimento.'); return; }
    const qty = manualQty.trim();
    const ok = await sendText(qty ? `${qty} de ${name}` : name, 'manual');
    if (ok) { setManualName(''); setManualQty(''); setMode(null); }
  }, [manualName, manualQty, sendText]);

  // ── Editar / remover (direto na tabela) ────────────────────────────────────
  const startEdit = useCallback((item) => {
    setEditingId(item.id);
    setDraft({ name: item.name, qty: item.quantity_description ?? '', exp: item.expiration_date ?? '' });
  }, []);

  const saveEdit = useCallback(async () => {
    const name = draft.name.trim();
    const qty = draft.qty.trim();
    const exp = draft.exp.trim();
    if (!name) { Alert.alert('Nome do alimento', 'O nome não pode ficar vazio.'); return; }
    if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
      Alert.alert('Data de validade', 'Use o formato AAAA-MM-DD (ex.: 2026-09-30) ou deixe em branco.');
      return;
    }
    const { error } = await supabase
      .from('pantry_items')
      .update({
        name,
        quantity_description: qty || 'quantidade não informada',
        expiration_date: exp || null,
        updated_at: new Date().toISOString(),   // não há gatilho no banco: atualizamos aqui
      })
      .eq('id', editingId)
      .eq('user_id', userId);
    if (error) { Alert.alert('Não foi possível salvar', error.message); return; }
    setEditingId(null);
    load();
  }, [draft, editingId, userId, load]);

  const removeItem = useCallback((item) => {
    Alert.alert('Remover item', `Remover "${item.name}" da despensa?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('pantry_items').delete().eq('id', item.id).eq('user_id', userId);
          if (error) Alert.alert('Não foi possível remover', error.message);
          else load();
        },
      },
    ]);
  }, [userId, load]);

  // ── Agrupar por categoria ──────────────────────────────────────────────────
  const groups = useMemo(() => {
    const map = {};
    for (const it of items) {
      const c = categoryOf(it);
      (map[c] = map[c] ?? []).push(it);
    }
    return CATEGORY_ORDER.filter((c) => map[c]).map((c) => ({ category: c, items: map[c] }));
  }, [items]);

  const listAgeDays = useMemo(() => daysSinceLastUpdate(items), [items]);
  const busy = !!busyMsg;

  // ── Acesso ─────────────────────────────────────────────────────────────────
  if (!hasPremiumAccess(profile)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Header navigation={navigation} styles={styles} colors={colors} />
        <Text style={[styles.muted, { padding: SPACING.md }]}>Recurso disponível para assinantes.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Header navigation={navigation} styles={styles} colors={colors} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          <Text style={styles.intro}>
            Cadastre o que você tem em casa. As sugestões de refeição usam esta lista como ingredientes disponíveis.
          </Text>

          {/* Botões de adicionar */}
          <View style={styles.addRow}>
            <AddButton icon="camera-outline" label="Foto" onPress={handlePhoto} disabled={busy} styles={styles} colors={colors} />
            <AddButton icon="create-outline" label="Texto" onPress={() => setMode(mode === 'text' ? null : 'text')} active={mode === 'text'} disabled={busy} styles={styles} colors={colors} />
            <AddButton icon="add-circle-outline" label="Manual" onPress={() => setMode(mode === 'manual' ? null : 'manual')} active={mode === 'manual'} disabled={busy} styles={styles} colors={colors} />
          </View>

          {mode === 'text' && (
            <View style={styles.formBox}>
              <Text style={styles.fieldLabel}>Escreva ou cole sua lista (pode ser em qualquer formato)</Text>
              <TextInput
                style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]}
                value={freeText}
                onChangeText={setFreeText}
                placeholder="Ex.: 2kg de arroz, 1 dúzia de ovos, 3 cenouras, leite…"
                placeholderTextColor={colors.textSubtitle}
                multiline
                editable={!busy}
                maxLength={1500}
              />
              <TouchableOpacity style={[styles.primaryBtn, busy && styles.btnDisabled]} onPress={submitFreeText} disabled={busy}>
                <Text style={styles.primaryBtnText}>Adicionar à despensa</Text>
              </TouchableOpacity>
            </View>
          )}

          {mode === 'manual' && (
            <View style={styles.formBox}>
              <Text style={styles.fieldLabel}>Alimento</Text>
              <TextInput
                style={styles.input}
                value={manualName}
                onChangeText={setManualName}
                placeholder="Ex.: arroz integral"
                placeholderTextColor={colors.textSubtitle}
                editable={!busy}
                maxLength={80}
              />
              <Text style={styles.fieldLabel}>Quantidade</Text>
              <TextInput
                style={styles.input}
                value={manualQty}
                onChangeText={setManualQty}
                placeholder="Ex.: 1kg, 6 unidades, meio pacote"
                placeholderTextColor={colors.textSubtitle}
                editable={!busy}
                maxLength={40}
              />
              <TouchableOpacity style={[styles.primaryBtn, busy && styles.btnDisabled]} onPress={submitManual} disabled={busy}>
                <Text style={styles.primaryBtnText}>Adicionar</Text>
              </TouchableOpacity>
            </View>
          )}

          {busy && (
            <View style={styles.busyRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.busyText}>{busyMsg}</Text>
            </View>
          )}

          {/* Aviso: lista toda sem atualização */}
          {items.length > 0 && listAgeDays > LIST_STALE_AFTER_DAYS && (
            <View style={styles.staleBanner}>
              <Ionicons name="time-outline" size={18} color={AMBER} />
              <Text style={styles.staleBannerText}>
                Sua despensa não é atualizada há {listAgeDays} dias. Confira se ainda tem tudo e remova o que acabou.
              </Text>
            </View>
          )}

          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: SPACING.lg }} />
          ) : groups.length === 0 ? (
            <Text style={[styles.muted, { marginTop: SPACING.lg, textAlign: 'center' }]}>
              Sua despensa está vazia. Adicione itens por foto, texto ou manualmente.
            </Text>
          ) : (
            groups.map((g) => (
              <View key={g.category} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Ionicons name={CATEGORY_INFO[g.category].icon} size={16} color={colors.primary} />
                  <Text style={styles.groupTitle}>{CATEGORY_INFO[g.category].label}</Text>
                  <Text style={styles.groupCount}>{g.items.length}</Text>
                </View>

                {g.items.map((it) => {
                  const fresh = getFreshness(it);
                  const editing = editingId === it.id;
                  return (
                    <View key={it.id} style={[styles.itemCard, fresh.status === 'expired' && styles.itemExpired]}>
                      {editing ? (
                        <View>
                          <Text style={styles.fieldLabel}>Alimento</Text>
                          <TextInput style={styles.input} value={draft.name} onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))} maxLength={80} />
                          <Text style={styles.fieldLabel}>Quantidade</Text>
                          <TextInput style={styles.input} value={draft.qty} onChangeText={(v) => setDraft((d) => ({ ...d, qty: v }))} maxLength={40} />
                          <Text style={styles.fieldLabel}>Validade (opcional, AAAA-MM-DD)</Text>
                          <TextInput
                            style={styles.input}
                            value={draft.exp}
                            onChangeText={(v) => setDraft((d) => ({ ...d, exp: v }))}
                            placeholder="2026-09-30"
                            placeholderTextColor={colors.textSubtitle}
                            keyboardType="numbers-and-punctuation"
                            maxLength={10}
                          />
                          <View style={styles.editActions}>
                            <TouchableOpacity onPress={() => setEditingId(null)}><Text style={styles.cancelText}>Cancelar</Text></TouchableOpacity>
                            <TouchableOpacity style={styles.saveBtn} onPress={saveEdit}><Text style={styles.saveBtnText}>Salvar</Text></TouchableOpacity>
                          </View>
                        </View>
                      ) : (
                        <View>
                          <View style={styles.itemTop}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.itemName}>{it.name}</Text>
                              <Text style={styles.itemQty}>{it.quantity_description}</Text>
                            </View>
                            <TouchableOpacity onPress={() => startEdit(it)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={`Editar ${it.name}`}>
                              <Ionicons name="pencil" size={18} color={colors.textSubtitle} />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => removeItem(it)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={`Remover ${it.name}`}>
                              <Ionicons name="trash-outline" size={18} color={colors.textSubtitle} />
                            </TouchableOpacity>
                          </View>
                          {fresh.message && (
                            <View style={styles.freshRow}>
                              <Ionicons name="warning-outline" size={14} color={fresh.status === 'expired' ? colors.danger : AMBER} />
                              <Text style={[styles.freshText, { color: fresh.status === 'expired' ? colors.danger : AMBER }]}>{fresh.message}</Text>
                            </View>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ))
          )}

          <Text style={styles.footnote}>
            Itens vindos de foto ou texto são identificados por IA e podem ter erros — sempre confira e corrija se preciso.
          </Text>
          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Header({ navigation, styles, colors }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Voltar">
        <Ionicons name="arrow-back" size={24} color={colors.textStrong} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Minha despensa</Text>
      <View style={{ width: 24 }} />
    </View>
  );
}

function AddButton({ icon, label, onPress, disabled, active, styles, colors }) {
  return (
    <TouchableOpacity
      style={[styles.addBtn, active && styles.addBtnActive, disabled && styles.btnDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Adicionar por ${label}`}
    >
      <Ionicons name={icon} size={22} color={active ? '#FFF' : colors.primary} />
      <Text style={[styles.addBtnText, active && { color: '#FFF' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  safe:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong },
  content:     { padding: SPACING.md },
  intro:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginBottom: SPACING.sm },
  muted:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19 },

  addRow:      { flexDirection: 'row', gap: 10 },
  addBtn:      { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: colors.primary },
  addBtnActive:{ backgroundColor: colors.primary },
  addBtnText:  { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary },

  formBox:     { marginTop: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: colors.lightGray },
  fieldLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle, marginTop: 8, marginBottom: 4 },
  input:       { fontFamily: FONTS.regular, fontSize: 14, color: colors.textStrong, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.background },
  primaryBtn:  { alignItems: 'center', backgroundColor: colors.primary, paddingVertical: 12, borderRadius: RADIUS.md, marginTop: SPACING.sm },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
  btnDisabled: { opacity: 0.5 },

  busyRow:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: SPACING.sm },
  busyText:    { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },

  staleBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: AMBER },
  staleBannerText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textStrong, lineHeight: 18 },

  group:       { marginTop: SPACING.md },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  groupTitle:  { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  groupCount:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },

  itemCard:    { borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, padding: SPACING.sm, marginTop: 8, backgroundColor: colors.surface },
  itemExpired: { borderColor: colors.danger },
  itemTop:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  itemQty:     { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  freshRow:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  freshText:   { flex: 1, fontFamily: FONTS.medium, fontSize: 12 },

  editActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 18, marginTop: SPACING.sm },
  cancelText:  { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  saveBtn:     { backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 9, borderRadius: RADIUS.sm },
  saveBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: '#FFF' },

  footnote:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: SPACING.lg, lineHeight: 17 },
});
