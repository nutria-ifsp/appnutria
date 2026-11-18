// src/components/PantryPanel.js
//
// "Minha despensa", agora como uma ABA da tela de Sugestões (substitui a antiga PantryScreen).
// Lista os alimentos que a pessoa tem em casa; as sugestões de refeição usam essa lista.
//
// Três formas de adicionar:
//   1. FOTO da geladeira/despensa → função analyze-pantry-photo (identifica alimentos e
//      quantidades, categoriza e JÁ SALVA os itens);
//   2. TEXTO livre ("2kg de arroz, 1 dúzia de ovos") → função parse-pantry-text;
//   3. FORMULÁRIO manual (nome + quantidade) → também passa pela parse-pantry-text, para o item
//      receber categoria e validade típica.
// Enquanto a IA trabalha aparece a tela de carregamento; se falhar, a tela de erro (cenoura triste).
//
// Editar (nome, quantidade, CATEGORIA e validade), "Ainda tenho" e remover são operações DIRETAS na
// tabela pantry_items (sem IA): a RLS garante que cada pessoa só mexe nos próprios itens.
//
// Alertas: item vencido / vencendo / "parado há muito tempo" (veja utils/pantry.js) e um aviso quando
// a lista inteira está sem atualização há mais de 30 dias. O botão "Ainda tenho" (para itens sem
// validade informada) renova o prazo: marca o item como conferido hoje.

import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../supabase';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { uriToBase64 } from '../utils/uploads';
import { analyzePantryPhoto, parsePantryText } from '../utils/aiApi';
import {
  CATEGORY_INFO, CATEGORY_ORDER, categoryOf, getFreshness,
  daysSinceLastUpdate, LIST_STALE_AFTER_DAYS,
} from '../utils/pantry';
import AILoading from './AILoading';
import AIErrorView from './AIErrorView';
import AIEmptyState from './AIEmptyState';
import { FONTS, SPACING, RADIUS } from '../theme';

const AMBER = '#E08E00';

export default function PantryPanel() {
  const { session } = useUser();
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);
  const userId = session?.user?.id;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);             // null | 'pantryPhoto' | 'pantryText' (qual carregamento mostrar)
  const [aiError, setAiError] = useState(null);       // { error, retry } quando a IA falha

  const [mode, setMode] = useState(null);             // null | 'text' | 'manual'
  const [freeText, setFreeText] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState('');

  const [editingId, setEditingId] = useState(null);   // id do item em edição
  const [draft, setDraft] = useState({ name: '', qty: '', exp: '', category: 'outros' });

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

  useFocusEffect(useCallback(() => {
    load().finally(() => setLoading(false));
  }, [load]));

  // ── Adicionar por FOTO ─────────────────────────────────────────────────────
  const sendPhoto = useCallback(async (uri) => {
    setAiError(null);
    setBusy('pantryPhoto');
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
      setAiError({ error: e, retry: () => sendPhoto(uri) });
    } finally {
      setBusy(null);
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
    setAiError(null);
    setBusy('pantryText');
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
      setAiError({ error: e, retry: () => sendText(text, source) });
      return false;
    } finally {
      setBusy(null);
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

  // ── Editar / renovar / remover (direto na tabela) ──────────────────────────
  const startEdit = useCallback((item) => {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      qty: item.quantity_description ?? '',
      exp: item.expiration_date ?? '',
      category: categoryOf(item),
    });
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
        category: draft.category,
        expiration_date: exp || null,
        updated_at: new Date().toISOString(),   // não há gatilho no banco: atualizamos aqui
      })
      .eq('id', editingId)
      .eq('user_id', userId);
    if (error) { Alert.alert('Não foi possível salvar', error.message); return; }
    setEditingId(null);
    load();
  }, [draft, editingId, userId, load]);

  // "Ainda tenho": a pessoa confirma que o item continua em casa → o relógio de validade recomeça hoje.
  const renewItem = useCallback(async (item) => {
    const { error } = await supabase
      .from('pantry_items')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', item.id)
      .eq('user_id', userId);
    if (error) Alert.alert('Não foi possível atualizar', error.message);
    else load();
  }, [userId, load]);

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
  const isBusy = !!busy;

  return (
    <View>
      <Text style={styles.intro}>
        Cadastre o que você tem em casa. As sugestões de refeição usam esta lista como ingredientes disponíveis.
      </Text>

      {/* Botões de adicionar */}
      <View style={styles.addRow}>
        <AddButton icon="camera-outline" label="Foto" onPress={handlePhoto} disabled={isBusy} styles={styles} P={P} />
        <AddButton icon="create-outline" label="Texto" onPress={() => setMode(mode === 'text' ? null : 'text')} active={mode === 'text'} disabled={isBusy} styles={styles} P={P} />
        <AddButton icon="add-circle-outline" label="Manual" onPress={() => setMode(mode === 'manual' ? null : 'manual')} active={mode === 'manual'} disabled={isBusy} styles={styles} P={P} />
      </View>

      {mode === 'text' && !isBusy && (
        <View style={styles.formBox}>
          <Text style={styles.fieldLabel}>Escreva ou cole sua lista (pode ser em qualquer formato)</Text>
          <TextInput
            style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]}
            value={freeText}
            onChangeText={setFreeText}
            placeholder="Ex.: 2kg de arroz, 1 dúzia de ovos, 3 cenouras, leite…"
            placeholderTextColor={colors.textSubtitle}
            multiline
            maxLength={1500}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={submitFreeText} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Adicionar à despensa</Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'manual' && !isBusy && (
        <View style={styles.formBox}>
          <Text style={styles.fieldLabel}>Alimento</Text>
          <TextInput
            style={styles.input}
            value={manualName}
            onChangeText={setManualName}
            placeholder="Ex.: arroz integral"
            placeholderTextColor={colors.textSubtitle}
            maxLength={80}
          />
          <Text style={styles.fieldLabel}>Quantidade</Text>
          <TextInput
            style={styles.input}
            value={manualQty}
            onChangeText={setManualQty}
            placeholder="Ex.: 1kg, 6 unidades, meio pacote"
            placeholderTextColor={colors.textSubtitle}
            maxLength={40}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={submitManual} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Adicionar</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* IA trabalhando → tela de carregamento */}
      {isBusy && <AILoading variant={busy} style={{ marginTop: SPACING.sm }} />}

      {/* IA falhou → tela de erro (cenoura triste) */}
      {aiError && !isBusy && (
        <View style={{ marginTop: SPACING.sm }}>
          <AIErrorView error={aiError.error} onRetry={aiError.retry} />
          <TouchableOpacity style={styles.linkBtn} onPress={() => setAiError(null)}>
            <Text style={styles.linkBtnText}>Fechar aviso</Text>
          </TouchableOpacity>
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
        <ActivityIndicator color={P.main} style={{ marginTop: SPACING.lg }} />
      ) : groups.length === 0 ? (
        !isBusy && (
          <AIEmptyState
            icon="basket-outline"
            title="Sua despensa está vazia"
            message="Adicione os alimentos que você tem em casa — por foto, texto ou manualmente. Assim as sugestões de refeição usam o que você já tem e você economiza."
          />
        )
      ) : (
        groups.map((g) => (
          <View key={g.category} style={styles.group}>
            <View style={styles.groupHeader}>
              <View style={styles.groupIcon}>
                <Ionicons name={CATEGORY_INFO[g.category].icon} size={15} color={P.main} />
              </View>
              <Text style={styles.groupTitle}>{CATEGORY_INFO[g.category].label}</Text>
              <Text style={styles.groupCount}>{g.items.length}</Text>
            </View>

            {g.items.map((it) => {
              const fresh = getFreshness(it);
              const editing = editingId === it.id;
              // "Ainda tenho" só faz sentido quando NÃO há validade informada (o prazo é estimado)
              const canRenew = !it.expiration_date && (fresh.status === 'old' || fresh.status === 'soon');
              return (
                <View key={it.id} style={[styles.itemCard, fresh.status === 'expired' && styles.itemExpired]}>
                  {editing ? (
                    <View>
                      <Text style={styles.fieldLabel}>Alimento</Text>
                      <TextInput style={styles.input} value={draft.name} onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))} maxLength={80} />
                      <Text style={styles.fieldLabel}>Quantidade</Text>
                      <TextInput style={styles.input} value={draft.qty} onChangeText={(v) => setDraft((d) => ({ ...d, qty: v }))} maxLength={40} />

                      <Text style={styles.fieldLabel}>Categoria</Text>
                      <View style={styles.chipsWrap}>
                        {CATEGORY_ORDER.map((c) => {
                          const on = draft.category === c;
                          return (
                            <TouchableOpacity
                              key={c}
                              style={[styles.chip, on && styles.chipOn]}
                              onPress={() => setDraft((d) => ({ ...d, category: c }))}
                              accessibilityRole="button"
                              accessibilityState={{ selected: on }}
                            >
                              <Ionicons name={CATEGORY_INFO[c].icon} size={13} color={on ? P.onMain : P.main} />
                              <Text style={[styles.chipText, on && { color: P.onMain }]}>{CATEGORY_INFO[c].label}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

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
                      {canRenew && (
                        <TouchableOpacity style={styles.renewBtn} onPress={() => renewItem(it)} accessibilityRole="button">
                          <Ionicons name="checkmark-circle-outline" size={15} color={P.main} />
                          <Text style={styles.renewText}>Ainda tenho</Text>
                        </TouchableOpacity>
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
    </View>
  );
}

function AddButton({ icon, label, onPress, disabled, active, styles, P }) {
  return (
    <TouchableOpacity
      style={[styles.addBtn, active && styles.addBtnActive, disabled && styles.btnDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Adicionar por ${label}`}
    >
      <Ionicons name={icon} size={22} color={active ? P.onMain : P.main} />
      <Text style={[styles.addBtnText, active && { color: P.onMain }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors, P) => StyleSheet.create({
  intro:       { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginBottom: SPACING.sm },

  addRow:      { flexDirection: 'row', gap: 10 },
  addBtn:      { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: P.main, backgroundColor: P.soft },
  addBtnActive:{ backgroundColor: P.main },
  addBtnText:  { fontFamily: FONTS.bold, fontSize: 13, color: P.main },
  btnDisabled: { opacity: 0.5 },

  formBox:     { marginTop: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: P.soft, borderWidth: 1, borderColor: P.border },
  fieldLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle, marginTop: 8, marginBottom: 4 },
  input:       { fontFamily: FONTS.regular, fontSize: 14, color: colors.textStrong, borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.background },
  primaryBtn:  { alignItems: 'center', backgroundColor: P.main, paddingVertical: 12, borderRadius: RADIUS.md, marginTop: SPACING.sm },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: P.onMain },

  linkBtn:     { alignSelf: 'center', paddingVertical: 8, marginTop: 4 },
  linkBtnText: { fontFamily: FONTS.medium, fontSize: 13, color: P.main, textDecorationLine: 'underline' },

  staleBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: AMBER },
  staleBannerText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textStrong, lineHeight: 18 },

  group:       { marginTop: SPACING.md },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  groupIcon:   { width: 26, height: 26, borderRadius: 13, backgroundColor: P.soft, alignItems: 'center', justifyContent: 'center' },
  groupTitle:  { fontFamily: FONTS.bold, fontSize: 14, color: P.mid },
  groupCount:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },

  itemCard:    { borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.md, padding: SPACING.sm, marginTop: 8, backgroundColor: colors.surface },
  itemExpired: { borderColor: colors.danger },
  itemTop:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  itemQty:     { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  freshRow:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  freshText:   { flex: 1, fontFamily: FONTS.medium, fontSize: 12 },
  renewBtn:    { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: P.soft },
  renewText:   { fontFamily: FONTS.bold, fontSize: 12, color: P.main },

  chipsWrap:   { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full, borderWidth: 1, borderColor: P.border, backgroundColor: P.soft },
  chipOn:      { backgroundColor: P.main, borderColor: P.main },
  chipText:    { fontFamily: FONTS.medium, fontSize: 12, color: P.mid },

  editActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 18, marginTop: SPACING.sm },
  cancelText:  { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  saveBtn:     { backgroundColor: P.main, paddingHorizontal: 18, paddingVertical: 9, borderRadius: RADIUS.sm },
  saveBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: P.onMain },

  footnote:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: SPACING.lg, lineHeight: 17 },
});
