// src/screens/ReportsCenterScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Central de Denúncias — MUST #1. Acesso restrito a administradores
// (tabela public.admins). A tela também se protege sozinha: se por
// algum motivo alguém sem permissão navegar até aqui, o Supabase RLS
// simplesmente não retorna nenhuma denúncia e mostramos um aviso.

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator, Alert, Modal, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAdmin } from '../hooks/useAdmin';
import { useUser } from '../context/UserContext';
import { supabase } from '../../supabase';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');

const REASON_LABELS = {
  spam:              'Spam ou propaganda',
  conteudo_impropio: 'Conteúdo impróprio ou ofensivo',
  assedio_bullying:  'Assédio ou bullying',
  fora_do_tema:      'Não relacionado à alimentação saudável',
  outro:             'Outro motivo',
};

const FILTERS = [
  { key: 'pending',  label: 'Pendentes' },
  { key: 'resolved', label: 'Resolvidas' },
  { key: 'dismissed', label: 'Ignoradas' },
];

// ── HeaderBar ────────────────────────────────────────────────────────────────
function HeaderBar({ onBack }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Ionicons name="arrow-back" size={24} color={COLORS.textStrong} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Central de Denúncias</Text>
      <View style={{ width: 24 }} />
    </View>
  );
}

// ── FilterTabs ───────────────────────────────────────────────────────────────
function FilterTabs({ active, onChange, counts }) {
  return (
    <View style={styles.filterRow}>
      {FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          style={[styles.filterChip, active === f.key && styles.filterChipActive]}
          onPress={() => onChange(f.key)}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, active === f.key && styles.filterTextActive]}>
            {f.label}{counts?.[f.key] != null ? ` (${counts[f.key]})` : ''}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ── ImagePreviewModal — visualizar o post denunciado em tela cheia ───────────
function ImagePreviewModal({ visible, uri, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.previewBackdrop} onPress={onClose}>
        {uri ? <Image source={{ uri }} style={styles.previewImage} resizeMode="contain" /> : null}
        <TouchableOpacity style={styles.previewClose} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="close" size={26} color="#FFF" />
        </TouchableOpacity>
      </Pressable>
    </Modal>
  );
}

// ── ReportCard ───────────────────────────────────────────────────────────────
function ReportCard({ report, onViewPost, onRemovePost, onDismiss, busy }) {
  const post     = report.posts;
  const reporter = report.reporter;
  const author   = post?.profiles;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.reasonBadgeText}>{REASON_LABELS[report.reason] ?? report.reason}</Text>
        <Text style={styles.dateText}>{formatDate(report.created_at)}</Text>
      </View>

      <View style={styles.cardBody}>
        <TouchableOpacity onPress={() => onViewPost(post?.image_url)} activeOpacity={0.85}>
          <Image
            source={post?.image_url ? { uri: post.image_url } : DEFAULT_AVATAR}
            style={styles.postThumb}
          />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.metaLine}>
            <Text style={styles.metaLabel}>Autor do post: </Text>
            {author?.username ?? 'usuário removido'}
          </Text>
          <Text style={styles.metaLine}>
            <Text style={styles.metaLabel}>Denunciado por: </Text>
            {reporter?.username ?? 'usuário removido'}
          </Text>
          {report.description ? (
            <Text style={styles.descriptionText} numberOfLines={3}>
              “{report.description}”
            </Text>
          ) : null}
        </View>
      </View>

      {report.status === 'pending' ? (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.dismissBtn]}
            onPress={() => onDismiss(report.id)}
            disabled={busy}
          >
            <Ionicons name="checkmark-outline" size={16} color={COLORS.textStrong} />
            <Text style={styles.dismissText}>Ignorar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.removeBtn]}
            onPress={() => onRemovePost(report.id, post?.id)}
            disabled={busy || !post?.id}
          >
            <Ionicons name="trash-outline" size={16} color="#FFF" />
            <Text style={styles.removeText}>Remover post</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.resolvedTag}>
          <Ionicons
            name={report.status === 'resolved' ? 'checkmark-circle' : 'close-circle-outline'}
            size={14}
            color={report.status === 'resolved' ? COLORS.secondary : COLORS.textSubtitle}
          />
          <Text style={styles.resolvedTagText}>
            {report.status === 'resolved' ? 'Post removido' : 'Denúncia ignorada'}
          </Text>
        </View>
      )}
    </View>
  );
}

// ── EmptyState ───────────────────────────────────────────────────────────────
function EmptyState({ filter }) {
  const msg = filter === 'pending'
    ? 'Nenhuma denúncia pendente. Tudo em ordem! 🎉'
    : 'Nenhuma denúncia por aqui ainda.';
  return (
    <View style={styles.emptyContainer}>
      <Ionicons name="shield-checkmark-outline" size={40} color={COLORS.lightGray} />
      <Text style={styles.emptyText}>{msg}</Text>
    </View>
  );
}

// ── ReportsCenterScreen ────────────────────────────────────────────────────────
export default function ReportsCenterScreen({ navigation }) {
  const { isAdmin, checking } = useAdmin();
  const { session } = useUser();
  const adminId = session?.user?.id;

  const [filter,      setFilter]      = useState('pending');
  const [reports,     setReports]     = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [busyId,      setBusyId]      = useState(null);
  const [previewUri,  setPreviewUri]  = useState(null);

  const fetchReports = useCallback(async (status) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('reports')
      .select(`
        id, reason, description, status, created_at, post_id,
        reporter:profiles!reports_reporter_id_fkey ( id, username, avatar_url ),
        posts ( id, image_url, caption, profiles ( id, username, avatar_url ) )
      `)
      .eq('status', status)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('ReportsCenterScreen.fetchReports:', error.message);
      setReports([]);
    } else {
      setReports(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) fetchReports(filter);
  }, [isAdmin, filter, fetchReports]);

  // ── Remover post denunciado ────────────────────────────────────────────────
  const handleRemovePost = useCallback((reportId, postId) => {
    Alert.alert(
      'Remover post',
      'Esta publicação será excluída permanentemente. Deseja continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            setBusyId(reportId);
            try {
              if (postId) {
                await supabase.from('posts').delete().eq('id', postId);
              }
              // O post pode não existir mais (já removido) — marcamos como
              // resolvida de qualquer forma, e o mesmo vale para outras
              // denúncias pendentes do mesmo post.
              await supabase
                .from('reports')
                .update({ status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: adminId })
                .eq('post_id', postId)
                .eq('status', 'pending');
              setReports(prev => prev.filter(r => r.id !== reportId));
            } catch (err) {
              Alert.alert('Erro', 'Não foi possível remover o post. Tente novamente.');
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  }, []);

  // ── Ignorar denúncia (mantém o post no ar) ────────────────────────────────
  const handleDismiss = useCallback(async (reportId) => {
    setBusyId(reportId);
    try {
      await supabase
        .from('reports')
        .update({ status: 'dismissed', resolved_at: new Date().toISOString(), resolved_by: adminId })
        .eq('id', reportId);
      setReports(prev => prev.filter(r => r.id !== reportId));
    } catch (err) {
      Alert.alert('Erro', 'Não foi possível atualizar a denúncia.');
    } finally {
      setBusyId(null);
    }
  }, []);

  // ── Guarda de acesso ───────────────────────────────────────────────────────
  if (checking) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <HeaderBar onBack={() => navigation.goBack()} />
        <View style={styles.centerLoader}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <HeaderBar onBack={() => navigation.goBack()} />
        <View style={styles.emptyContainer}>
          <Ionicons name="lock-closed-outline" size={40} color={COLORS.lightGray} />
          <Text style={styles.emptyText}>Você não tem acesso a esta área.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <HeaderBar onBack={() => navigation.goBack()} />
      <FilterTabs active={filter} onChange={setFilter} />

      {loading ? (
        <View style={styles.centerLoader}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ReportCard
              report={item}
              busy={busyId === item.id}
              onViewPost={setPreviewUri}
              onRemovePost={handleRemovePost}
              onDismiss={handleDismiss}
            />
          )}
          contentContainerStyle={reports.length === 0 ? { flex: 1 } : styles.listContent}
          ListEmptyComponent={<EmptyState filter={filter} />}
          onRefresh={() => fetchReports(filter)}
          refreshing={loading}
        />
      )}

      <ImagePreviewModal
        visible={!!previewUri}
        uri={previewUri}
        onClose={() => setPreviewUri(null)}
      />
    </SafeAreaView>
  );
}

function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: COLORS.background },
  header:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  headerTitle:   { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },

  filterRow:     { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  filterChip:    { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.lightGray },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterText:    { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.textSubtitle },
  filterTextActive: { color: '#FFF' },

  centerLoader:  { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent:   { padding: SPACING.md, gap: 12 },

  card:          { backgroundColor: '#FFF', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.lightGray, padding: 12, marginBottom: 12 },
  cardHeader:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  reasonBadgeText: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.danger },
  dateText:      { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textSubtitle },

  cardBody:      { flexDirection: 'row', gap: 10 },
  postThumb:     { width: 64, height: 64, borderRadius: 10, backgroundColor: COLORS.lightGray },
  metaLine:      { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.textStrong, marginBottom: 2 },
  metaLabel:     { fontFamily: FONTS.bold, color: COLORS.textStrong },
  descriptionText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSubtitle, marginTop: 4, fontStyle: 'italic' },

  actionsRow:    { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10 },
  dismissBtn:    { backgroundColor: COLORS.lightGray },
  dismissText:   { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.textStrong },
  removeBtn:     { backgroundColor: COLORS.danger },
  removeText:    { fontFamily: FONTS.bold, fontSize: 13, color: '#FFF' },

  resolvedTag:      { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  resolvedTagText:  { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.textSubtitle },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl, gap: 10 },
  emptyText:      { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle, textAlign: 'center' },

  previewBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  previewImage:    { width: '100%', height: '80%' },
  previewClose:    { position: 'absolute', top: 50, right: 20, padding: 6 },
});
