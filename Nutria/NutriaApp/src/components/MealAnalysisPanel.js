// src/components/MealAnalysisPanel.js
//
// Painel de análise nutricional por IA, usado na tela de publicação
// (AddCaptionScreen). Fluxo:
//   1. A pessoa toca em "Analisar com IA" → a foto vai para a função analyze-meal.
//   2. Aparecem os alimentos identificados, com calorias e macros por item e no total.
//   3. Cada item pode ser EDITADO (nome e/ou quantidade, em qualquer idioma) ou REMOVIDO.
//   4. Itens editados são recalculados SÓ POR TEXTO (função reanalyze-item): não reenvia
//      a foto e não refaz os itens que já estavam certos — gasta menos tokens.
//   5. O painel avisa o componente pai (onChange) com os itens, o total e se há itens
//      editados ainda não recalculados; o pai usa isso na hora de publicar.
//
// Itens que a IA não conseguiu identificar (recognized = false) aparecem com o motivo,
// ficam FORA da soma e podem ser corrigidos pelo mesmo caminho de edição.

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ActivityIndicator, StyleSheet, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { uriToBase64 } from '../utils/uploads';
import { analyzeMeal, reanalyzeItems } from '../utils/aiApi';
import {
  itemsFromAnalysis, buildItemText, sumNutrition, hasPendingItems,
} from '../utils/mealAnalysis';
import { FONTS, SPACING, RADIUS } from '../theme';

const AMBER = '#E08E00'; // cor de "atenção" (não existe no tema)

// Arredonda para 1 casa decimal (a IA às vezes devolve 12.3456) — só para exibir.
const fmt = (v) => Math.round((Number(v) || 0) * 10) / 10;

export default function MealAnalysisPanel({ photoUri, disabled = false, onChange }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // 'idle' (ainda não analisou) | 'analyzing' | 'ready' (resultado na tela)
  const [phase, setPhase] = useState('idle');
  const [items, setItems] = useState([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);
  const [recalculating, setRecalculating] = useState(false);

  // Guarda qual foto está em uso, para ignorar a resposta da IA caso a pessoa
  // troque a foto enquanto a análise ainda está rodando.
  const photoRef = useRef(photoUri);

  // Trocou a foto de capa → a análise antiga não vale mais; volta ao início.
  useEffect(() => {
    photoRef.current = photoUri;
    setPhase('idle');
    setItems([]);
    setNotes('');
    setError(null);
  }, [photoUri]);

  // Avisa o componente pai sempre que os itens mudam.
  useEffect(() => {
    onChange?.({
      hasAnalysis: phase === 'ready' && items.length > 0,
      items,
      total: sumNutrition(items),
      pending: hasPendingItems(items),
    });
  }, [items, phase, onChange]);

  const total = useMemo(() => sumNutrition(items), [items]);
  const dirtyCount = useMemo(() => items.filter((i) => i.dirty).length, [items]);
  const busy = phase === 'analyzing' || recalculating;

  // ── 1) Analisar a foto ────────────────────────────────────────────────────
  const handleAnalyze = useCallback(async () => {
    if (!photoUri || busy || disabled) return;
    const requestedUri = photoUri;
    setPhase('analyzing');
    setError(null);
    try {
      const base64 = await uriToBase64(requestedUri);
      const result = await analyzeMeal(base64, 'image/jpeg');
      if (photoRef.current !== requestedUri) return; // trocou de foto no meio: descarta

      const list = itemsFromAnalysis(result);
      if (list.length === 0) {
        setError('Não identificamos alimentos nesta foto. Tente uma foto com o prato bem visível.');
        setPhase('idle');
        return;
      }
      setItems(list);
      setNotes(result?.notes ?? '');
      setPhase('ready');
    } catch (e) {
      if (photoRef.current !== requestedUri) return;
      setError(e.message || 'Não foi possível analisar a foto.');
      setPhase('idle');
    }
  }, [photoUri, busy, disabled]);

  // ── 2) Editar / remover itens ─────────────────────────────────────────────
  const patchItem = useCallback((key, patch) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }, []);

  // Ao digitar, marcamos o item como "pendente" (dirty) se o texto ficou diferente
  // do que a IA já calculou.
  const changeDraft = useCallback((key, field, value) => {
    setItems((prev) => prev.map((it) => {
      if (it.key !== key) return it;
      const next = { ...it, [field]: value };
      next.dirty =
        next.draftName.trim() !== it.name.trim() ||
        next.draftQuantity.trim() !== it.quantity.trim();
      return next;
    }));
  }, []);

  const removeItem = useCallback((item) => {
    Alert.alert('Remover item', `Remover "${item.name || 'este item'}" da análise?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => setItems((prev) => prev.filter((i) => i.key !== item.key)) },
    ]);
  }, []);

  // ── 3) Recalcular só os itens editados (texto, sem imagem) ────────────────
  const handleRecalculate = useCallback(async () => {
    const dirtyItems = items.filter((i) => i.dirty);
    if (dirtyItems.length === 0 || recalculating) return;

    if (dirtyItems.some((i) => !i.draftName.trim())) {
      Alert.alert('Nome do alimento', 'Preencha o nome de todos os itens editados (ou remova o item).');
      return;
    }

    setRecalculating(true);
    try {
      const texts = dirtyItems.map((i) => buildItemText(i.draftName, i.draftQuantity));
      const result = await reanalyzeItems(texts);
      const results = Array.isArray(result?.items) ? result.items : [];

      setItems((prev) => prev.map((it) => {
        const idx = dirtyItems.findIndex((d) => d.key === it.key);
        if (idx === -1) return it;                       // item não editado: fica como está
        const r = results.find((x) => x.input_index === idx);
        if (!r) return it;                               // a IA não respondeu este: continua pendente

        const ok = r.recognized !== false && !!r.estimated_nutrition;
        const name = (r.name || it.draftName).trim();
        const quantity = (r.estimated_quantity || it.draftQuantity).trim();
        return {
          ...it,
          name,
          quantity,
          nutrition: ok ? r.estimated_nutrition : null,
          recognized: ok,
          reason: ok ? null : (r.unrecognized_reason || 'Não reconhecemos este alimento. Tente escrever de outra forma.'),
          confidence: null,
          edited: true,
          draftName: name,
          draftQuantity: quantity,
          dirty: false,
          editing: false,
        };
      }));
    } catch (e) {
      Alert.alert('Não foi possível recalcular', e.message || 'Tente novamente.');
    } finally {
      setRecalculating(false);
    }
  }, [items, recalculating]);

  // ── Tela ──────────────────────────────────────────────────────────────────
  if (phase === 'idle' || phase === 'analyzing') {
    return (
      <View>
        <Text style={styles.help}>
          A IA identifica os alimentos da foto de capa e estima calorias e macronutrientes.
          É uma estimativa: você pode corrigir qualquer item. Só você vê esta análise.
        </Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryBtn, (!photoUri || busy || disabled) && styles.btnDisabled]}
          onPress={handleAnalyze}
          disabled={!photoUri || busy || disabled}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Analisar a refeição com IA"
        >
          {phase === 'analyzing' ? (
            <>
              <ActivityIndicator size="small" color="#FFF" />
              <Text style={styles.primaryBtnText}>Analisando sua refeição…</Text>
            </>
          ) : (
            <>
              <Ionicons name="sparkles" size={16} color="#FFF" />
              <Text style={styles.primaryBtnText}>Analisar com IA</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View>
      {/* Total da refeição */}
      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total estimado</Text>
        <Text style={styles.totalKcal}>≈ {total.calories_kcal} kcal</Text>
        <View style={styles.macroRow}>
          <MacroChip label="Carboidratos" value={total.carbs_g} styles={styles} />
          <MacroChip label="Proteínas" value={total.protein_g} styles={styles} />
          <MacroChip label="Gorduras" value={total.fat_g} styles={styles} />
        </View>
        {dirtyCount > 0 && (
          <Text style={styles.pendingNote}>
            O total ainda não inclui {dirtyCount === 1 ? 'o item editado' : 'os itens editados'}. Toque em “Recalcular” para atualizar.
          </Text>
        )}
      </View>

      {/* Lista de itens */}
      {items.map((it) => (
        <View key={it.key} style={[styles.itemCard, !it.recognized && styles.itemCardError]}>
          {it.editing ? (
            <View>
              <Text style={styles.fieldLabel}>Alimento (pode escrever em qualquer idioma)</Text>
              <TextInput
                style={styles.input}
                value={it.draftName}
                onChangeText={(v) => changeDraft(it.key, 'draftName', v)}
                placeholder="Ex.: arroz integral, cinnamon roll…"
                placeholderTextColor={colors.textSubtitle}
                editable={!busy}
                maxLength={80}
              />
              <Text style={styles.fieldLabel}>Quantidade</Text>
              <TextInput
                style={styles.input}
                value={it.draftQuantity}
                onChangeText={(v) => changeDraft(it.key, 'draftQuantity', v)}
                placeholder="Ex.: 150g, 2 fatias, 1 xícara"
                placeholderTextColor={colors.textSubtitle}
                editable={!busy}
                maxLength={40}
              />
              <TouchableOpacity
                style={styles.linkBtn}
                onPress={() => patchItem(it.key, { editing: false })}
                accessibilityRole="button"
              >
                <Text style={styles.linkBtnText}>Concluir edição</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <View style={styles.itemTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{it.dirty ? it.draftName : it.name}</Text>
                  <Text style={styles.itemQty}>{it.dirty ? it.draftQuantity : it.quantity}</Text>
                </View>
                {it.recognized && it.nutrition && !it.dirty && (
                  <Text style={styles.itemKcal}>{Math.round(it.nutrition.calories_kcal)} kcal</Text>
                )}
                <TouchableOpacity
                  onPress={() => patchItem(it.key, { editing: true })}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${it.name}`}
                >
                  <Ionicons name="pencil" size={18} color={colors.textSubtitle} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => removeItem(it)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${it.name}`}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.textSubtitle} />
                </TouchableOpacity>
              </View>

              {it.recognized && it.nutrition && !it.dirty && (
                <Text style={styles.itemMacros}>
                  C {fmt(it.nutrition.carbs_g)} g · P {fmt(it.nutrition.protein_g)} g · G {fmt(it.nutrition.fat_g)} g
                </Text>
              )}

              {it.dirty && (
                <Text style={styles.warnText}>Editado — recalcule para atualizar os valores.</Text>
              )}
              {!it.recognized && !it.dirty && (
                <Text style={styles.errorText}>{it.reason} Toque no lápis para corrigir.</Text>
              )}
              {it.recognized && !it.dirty && it.confidence === 'baixa' && (
                <Text style={styles.warnText}>
                  Não temos certeza deste item. Confira o nome e a quantidade (lápis).
                </Text>
              )}
            </View>
          )}
        </View>
      ))}

      {/* Botão de recalcular — só quando há itens editados */}
      {dirtyCount > 0 && (
        <TouchableOpacity
          style={[styles.primaryBtn, recalculating && styles.btnDisabled]}
          onPress={handleRecalculate}
          disabled={recalculating}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          {recalculating ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Ionicons name="refresh" size={16} color="#FFF" />
          )}
          <Text style={styles.primaryBtnText}>
            {recalculating
              ? 'Recalculando…'
              : `Recalcular ${dirtyCount} ${dirtyCount === 1 ? 'item editado' : 'itens editados'}`}
          </Text>
        </TouchableOpacity>
      )}

      {notes ? <Text style={styles.notes}>Observação da IA: {notes}</Text> : null}

      <Text style={styles.footnote}>
        Valores estimados por IA — podem variar. Só você vê esta análise.
      </Text>

      <TouchableOpacity style={styles.linkBtn} onPress={handleAnalyze} disabled={busy || disabled}>
        <Text style={styles.linkBtnText}>Analisar a foto novamente</Text>
      </TouchableOpacity>
    </View>
  );
}

function MacroChip({ label, value, styles }) {
  return (
    <View style={styles.macroChip}>
      <Text style={styles.macroValue}>{value} g</Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  help:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginBottom: SPACING.sm },
  errorText:   { fontFamily: FONTS.medium, fontSize: 12.5, color: colors.danger, marginTop: 6, lineHeight: 18 },
  warnText:    { fontFamily: FONTS.medium, fontSize: 12.5, color: AMBER, marginTop: 6, lineHeight: 18 },

  primaryBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary, paddingVertical: 13, borderRadius: RADIUS.md, marginTop: SPACING.sm },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF' },
  btnDisabled: { opacity: 0.5 },

  linkBtn:     { alignSelf: 'center', paddingVertical: 8, marginTop: 4 },
  linkBtnText: { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary, textDecorationLine: 'underline' },

  totalCard:   { backgroundColor: colors.lightGray, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm },
  totalLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle },
  totalKcal:   { fontFamily: FONTS.bold, fontSize: 26, color: colors.textStrong, marginTop: 2 },
  macroRow:    { flexDirection: 'row', gap: 8, marginTop: SPACING.sm },
  macroChip:   { flex: 1, backgroundColor: colors.background, borderRadius: RADIUS.sm, paddingVertical: 8, alignItems: 'center' },
  macroValue:  { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  macroLabel:  { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 1 },
  pendingNote: { fontFamily: FONTS.regular, fontSize: 12, color: AMBER, marginTop: SPACING.xs, lineHeight: 17 },

  itemCard:    { borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, padding: SPACING.sm, marginTop: 8, backgroundColor: colors.surface },
  itemCardError: { borderColor: colors.danger },
  itemTop:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  itemQty:     { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  itemKcal:    { fontFamily: FONTS.bold, fontSize: 13, color: colors.primary },
  itemMacros:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 6 },

  fieldLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle, marginTop: 8, marginBottom: 4 },
  input:       { fontFamily: FONTS.regular, fontSize: 14, color: colors.textStrong, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.background },

  notes:       { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, fontStyle: 'italic', marginTop: SPACING.sm, lineHeight: 17 },
  footnote:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: SPACING.sm, lineHeight: 17 },
});
