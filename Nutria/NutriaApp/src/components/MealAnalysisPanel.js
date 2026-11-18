// src/components/MealAnalysisPanel.js
//
// Painel de análise nutricional por IA (recurso Premium, em roxo), usado na tela de publicação
// (AddCaptionScreen). Fluxo:
//   1. A pessoa toca em "Analisar com IA" → a foto vai para a função analyze-meal.
//      Enquanto a IA trabalha, aparece a tela de carregamento com mensagens que se alternam.
//   2. Aparecem os alimentos identificados, com calorias e macros por item e no total. Os
//      grupos alimentares e as dietas sugeridos pela IA são enviados ao pai (onTags), que
//      pré-seleciona "O que tem no seu prato?" e "Esta refeição atende a...".
//   3. Cada item pode ser EDITADO (nome e/ou quantidade, em qualquer idioma) ou REMOVIDO, e é
//      possível ADICIONAR um alimento que a IA esqueceu.
//   4. Itens editados/adicionados são recalculados SÓ POR TEXTO (função reanalyze-item): não
//      reenvia a foto nem refaz os itens que já estavam certos — gasta menos tokens.
//   5. O painel avisa o pai (onChange) com os itens, o total e se há itens pendentes de
//      recálculo; o pai usa isso na hora de publicar.
//
// Se a IA falhar, aparece a tela de erro (cenoura triste) com botão para voltar à tela principal.
// Itens que a IA não conseguiu identificar (recognized = false) aparecem com o motivo, ficam
// FORA da soma e podem ser corrigidos pelo mesmo caminho de edição.

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { usePremiumColors } from '../theme/premium';
import { uriToBase64 } from '../utils/uploads';
import { analyzeMeal, reanalyzeItems } from '../utils/aiApi';
import {
  itemsFromAnalysis, buildItemText, sumNutrition, hasPendingItems, newEmptyItem, extractTags,
} from '../utils/mealAnalysis';
import AILoading from './AILoading';
import AIErrorView from './AIErrorView';
import { FONTS, SPACING, RADIUS } from '../theme';

const AMBER = '#E08E00'; // cor de "atenção" (não existe no tema)

// Arredonda para 1 casa decimal (a IA às vezes devolve 12.3456) — só para exibir.
const fmt = (v) => Math.round((Number(v) || 0) * 10) / 10;

export default function MealAnalysisPanel({ photoUri, disabled = false, onChange, onTags }) {
  const { colors } = useTheme();
  const P = usePremiumColors();
  const styles = useMemo(() => makeStyles(colors, P), [colors, P]);

  // 'idle' (ainda não analisou) | 'analyzing' | 'ready' (resultado na tela) | 'error'
  const [phase, setPhase] = useState('idle');
  const [items, setItems] = useState([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);             // falha da análise da foto
  const [recalcError, setRecalcError] = useState(null); // falha do recálculo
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
    setRecalcError(null);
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
    setRecalcError(null);
    try {
      const base64 = await uriToBase64(requestedUri);
      const result = await analyzeMeal(base64, 'image/jpeg');
      if (photoRef.current !== requestedUri) return; // trocou de foto no meio: descarta

      const list = itemsFromAnalysis(result);
      if (list.length === 0) {
        // A IA respondeu, mas não achou comida: mostramos a mesma tela de erro, com explicação.
        setError(new Error('Não identificamos alimentos nesta foto. Tente uma foto com o prato bem visível e bem iluminado.'));
        setPhase('error');
        return;
      }
      setItems(list);
      setNotes(result?.notes ?? '');
      setPhase('ready');
      // Pré-seleciona "O que tem no seu prato?" e "Esta refeição atende a..." no pai
      onTags?.(extractTags(result));
    } catch (e) {
      if (photoRef.current !== requestedUri) return;
      setError(e);
      setPhase('error');
    }
  }, [photoUri, busy, disabled, onTags]);

  // ── 2) Editar / remover / adicionar itens ─────────────────────────────────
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

  // "Concluir edição": fecha os campos. Um item NOVO deixado em branco é descartado.
  const finishEdit = useCallback((item) => {
    if (item.isNew && !item.draftName.trim()) {
      setItems((prev) => prev.filter((i) => i.key !== item.key));
    } else {
      patchItem(item.key, { editing: false });
    }
  }, [patchItem]);

  const removeItem = useCallback((item) => {
    Alert.alert('Remover item', `Remover "${item.name || item.draftName || 'este item'}" da análise?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => setItems((prev) => prev.filter((i) => i.key !== item.key)) },
    ]);
  }, []);

  const addItem = useCallback(() => {
    setItems((prev) => [...prev, newEmptyItem()]);
  }, []);

  // ── 3) Recalcular só os itens editados/adicionados (texto, sem imagem) ────
  const handleRecalculate = useCallback(async () => {
    const dirtyItems = items.filter((i) => i.dirty);
    if (dirtyItems.length === 0 || recalculating) return;

    if (dirtyItems.some((i) => !i.draftName.trim())) {
      Alert.alert('Nome do alimento', 'Preencha o nome de todos os itens editados (ou remova o item).');
      return;
    }

    setRecalculating(true);
    setRecalcError(null);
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
          isNew: false,
        };
      }));
    } catch (e) {
      setRecalcError(e);
    } finally {
      setRecalculating(false);
    }
  }, [items, recalculating]);

  // ── Tela: antes do resultado ──────────────────────────────────────────────
  if (phase === 'analyzing') {
    return <AILoading variant="meal" />;
  }

  if (phase === 'error') {
    return <AIErrorView error={error} onRetry={handleAnalyze} />;
  }

  if (phase === 'idle') {
    return (
      <View>
        <Text style={styles.help}>
          A IA identifica os alimentos da foto de capa e estima calorias e macronutrientes.
          É uma estimativa: você pode corrigir qualquer item. Só você vê esta análise.
        </Text>

        <TouchableOpacity
          style={[styles.primaryBtn, (!photoUri || disabled) && styles.btnDisabled]}
          onPress={handleAnalyze}
          disabled={!photoUri || disabled}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Analisar a refeição com IA"
        >
          <Ionicons name="sparkles" size={16} color={P.onMain} />
          <Text style={styles.primaryBtnText}>Analisar com IA</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Tela: resultado ───────────────────────────────────────────────────────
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
              <Text style={styles.fieldLabel}>
                {it.isNew ? 'Novo alimento (pode escrever em qualquer idioma)' : 'Alimento (pode escrever em qualquer idioma)'}
              </Text>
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
              <TouchableOpacity style={styles.linkBtn} onPress={() => finishEdit(it)} accessibilityRole="button">
                <Text style={styles.linkBtnText}>{it.isNew && !it.draftName.trim() ? 'Cancelar' : 'Concluir edição'}</Text>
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
                <Text style={styles.warnText}>
                  {it.edited && it.nutrition == null && !it.name ? 'Novo item — recalcule para ver os valores.' : 'Editado — recalcule para atualizar os valores.'}
                </Text>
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

      {/* Adicionar um alimento que a IA esqueceu */}
      <TouchableOpacity style={styles.addBtn} onPress={addItem} disabled={busy} activeOpacity={0.8} accessibilityRole="button">
        <Ionicons name="add-circle-outline" size={18} color={P.main} />
        <Text style={styles.addBtnText}>Adicionar alimento que faltou</Text>
      </TouchableOpacity>

      {/* Recálculo: carregando, erro ou botão */}
      {recalculating ? (
        <AILoading variant="recalc" style={{ marginTop: SPACING.sm }} />
      ) : recalcError ? (
        <View style={{ marginTop: SPACING.sm }}>
          <AIErrorView error={recalcError} onRetry={handleRecalculate} />
          <TouchableOpacity style={styles.linkBtn} onPress={() => setRecalcError(null)}>
            <Text style={styles.linkBtnText}>Fechar aviso</Text>
          </TouchableOpacity>
        </View>
      ) : dirtyCount > 0 ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={handleRecalculate} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name="refresh" size={16} color={P.onMain} />
          <Text style={styles.primaryBtnText}>
            {`Recalcular ${dirtyCount} ${dirtyCount === 1 ? 'item' : 'itens'}`}
          </Text>
        </TouchableOpacity>
      ) : null}

      {notes ? <Text style={styles.notes}>Observação da IA: {notes}</Text> : null}

      <Text style={styles.footnote}>
        Valores estimados por IA — podem variar. Só você vê esta análise. Os campos “O que tem no seu prato?”
        e “Esta refeição atende a…” foram preenchidos a partir da análise; você pode mudar o que quiser.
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

const makeStyles = (colors, P) => StyleSheet.create({
  help:        { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, lineHeight: 19, marginBottom: SPACING.sm },
  errorText:   { fontFamily: FONTS.medium, fontSize: 12.5, color: colors.danger, marginTop: 6, lineHeight: 18 },
  warnText:    { fontFamily: FONTS.medium, fontSize: 12.5, color: AMBER, marginTop: 6, lineHeight: 18 },

  primaryBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: P.main, paddingVertical: 13, borderRadius: RADIUS.md, marginTop: SPACING.sm, shadowColor: P.main, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 4 },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: P.onMain },
  btnDisabled: { opacity: 0.5 },

  linkBtn:     { alignSelf: 'center', paddingVertical: 8, marginTop: 4 },
  linkBtnText: { fontFamily: FONTS.medium, fontSize: 13, color: P.main, textDecorationLine: 'underline' },

  addBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, marginTop: 10, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: P.glow, borderStyle: 'dashed' },
  addBtnText:  { fontFamily: FONTS.bold, fontSize: 13, color: P.main },

  totalCard:   { backgroundColor: P.soft, borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm },
  totalLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: P.mid },
  totalKcal:   { fontFamily: FONTS.bold, fontSize: 26, color: colors.textStrong, marginTop: 2 },
  macroRow:    { flexDirection: 'row', gap: 8, marginTop: SPACING.sm },
  macroChip:   { flex: 1, backgroundColor: colors.background, borderRadius: RADIUS.sm, paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: P.border },
  macroValue:  { fontFamily: FONTS.bold, fontSize: 14, color: P.main },
  macroLabel:  { fontFamily: FONTS.regular, fontSize: 11, color: colors.textSubtitle, marginTop: 1 },
  pendingNote: { fontFamily: FONTS.regular, fontSize: 12, color: AMBER, marginTop: SPACING.xs, lineHeight: 17 },

  itemCard:    { borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.md, padding: SPACING.sm, marginTop: 8, backgroundColor: colors.surface },
  itemCardError: { borderColor: colors.danger },
  itemTop:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName:    { fontFamily: FONTS.bold, fontSize: 14, color: colors.textStrong },
  itemQty:     { fontFamily: FONTS.regular, fontSize: 12.5, color: colors.textSubtitle, marginTop: 1 },
  itemKcal:    { fontFamily: FONTS.bold, fontSize: 13, color: P.main },
  itemMacros:  { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 6 },

  fieldLabel:  { fontFamily: FONTS.medium, fontSize: 12, color: colors.textSubtitle, marginTop: 8, marginBottom: 4 },
  input:       { fontFamily: FONTS.regular, fontSize: 14, color: colors.textStrong, borderWidth: 1, borderColor: P.border, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.background },

  notes:       { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, fontStyle: 'italic', marginTop: SPACING.sm, lineHeight: 17 },
  footnote:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: SPACING.sm, lineHeight: 17 },
});
