// src/components/LikesListModal.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Lista de quem curtiu um post (bottom sheet). Com "Ocultar contagens" o número some,
// mas quem curtiu continua visível aqui. Não mostra total: só as pessoas.
//
// Duas consultas simples (likes → profiles) em vez de um embed, para não depender do
// nome da chave estrangeira.

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View, Text, Image, TouchableOpacity, FlatList, Modal, Pressable,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../../supabase';
import { FONTS } from '../theme';
import { getReaction } from '../utils/reactions';

const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');
const MAX_LIKERS = 200;

export default function LikesListModal({ visible, mode = 'likes', postId, onClose, onProfilePress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [users,   setUsers]   = useState([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      const { data: likes, error: likesErr } = await supabase
        .from(mode === 'reactions' ? 'post_reactions' : 'likes')
        .select(mode === 'reactions' ? 'user_id, reaction' : 'user_id')
        .eq('post_id', postId)
        .order('created_at', { ascending: false })
        .limit(MAX_LIKERS);
      if (!alive) return;
      if (likesErr) { setError(true); setUsers([]); setLoading(false); return; }

      const ids = [...new Set((likes ?? []).map(l => l.user_id))];
      if (ids.length === 0) { setUsers([]); setLoading(false); return; }

      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, avatar_url')
        .in('id', ids);
      if (!alive) return;
      // Mantém a ordem das curtidas (mais recente primeiro)
      const byId = new Map((profiles ?? []).map(p => [p.id, p]));
      const reactionOf = new Map((likes ?? []).map(l => [l.user_id, l.reaction]));
      setUsers(ids.map(id => byId.get(id)).filter(Boolean).map(p => ({ ...p, reaction: reactionOf.get(p.id) })));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [visible, postId, mode]);

  const handlePress = useCallback((userId) => {
    onClose();
    onProfilePress?.(userId);
  }, [onClose, onProfilePress]);

  const renderItem = useCallback(({ item }) => (
    <TouchableOpacity style={styles.row} onPress={() => handlePress(item.id)} activeOpacity={0.7}>
      <Image source={item.avatar_url ? { uri: item.avatar_url } : DEFAULT_AVATAR} style={styles.avatar} />
      <Text style={styles.username}>@{item.username}</Text>
      {mode === 'reactions' && <Text style={styles.reaction}>{getReaction(item.reaction)?.emoji}</Text>}
    </TouchableOpacity>
  ), [styles, handlePress]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{mode === 'reactions' ? 'Reações' : 'Curtidas'}</Text>
          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: 28 }} />
          ) : error ? (
            <Text style={styles.empty}>Não foi possível carregar.</Text>
          ) : users.length === 0 ? (
            <Text style={styles.empty}>{mode === 'reactions' ? 'Ninguém reagiu ainda.' : 'Ninguém curtiu ainda.'}</Text>
          ) : (
            <FlatList
              data={users}
              keyExtractor={(u) => u.id}
              renderItem={renderItem}
              style={{ maxHeight: 420 }}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:    { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  handle:   { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  title:    { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong, marginBottom: 8 },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  avatar:   { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.lightGray },
  username: { flex: 1, fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong },
  reaction: { fontSize: 20 },
  empty:    { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, textAlign: 'center', marginVertical: 28 },
});
