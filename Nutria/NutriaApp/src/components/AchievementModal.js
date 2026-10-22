// src/components/AchievementModal.js
//
// Detalhe de uma conquista, com o botão de compartilhar fora do app (imagem do cartão).

import React, { useMemo, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, Share, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import AchievementShareCard from './AchievementShareCard';
import { achievementShareMessage } from '../utils/achievements';
import { supabase } from '../../supabase';
import { uriToBytes } from '../utils/uploads';
import { FONTS } from '../theme';

export default function AchievementModal({ result, username, userId, onClose, onPosted }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const cardRef = useRef(null);
  const postCardRef = useRef(null);
  const [sharing, setSharing] = useState(false);
  const [posting, setPosting] = useState(false);
  if (!result) return null;

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      if (await Sharing.isAvailableAsync()) {
        const uri = await captureRef(cardRef, { format: 'png', quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartilhar conquista' });
      } else {
        await Share.share({ message: achievementShareMessage(result, username) });
      }
    } catch (e) {
      console.warn('AchievementModal.share:', e?.message);
      Alert.alert('Não foi possível compartilhar', 'Tente novamente em instantes.');
    } finally {
      setSharing(false);
    }
  };

  // Publica a badge no feed: a foto do post é a imagem do cartão (post_type 'achievement')
  const handlePost = async () => {
    if (posting || !userId) return;
    setPosting(true);
    let filePath = null;
    try {
      const uri = await captureRef(postCardRef, { format: 'jpg', quality: 0.9 });
      const bytes = await uriToBytes(uri);
      filePath = `${userId}/${Date.now()}-achievement.jpg`;
      const { error: uploadErr } = await supabase.storage.from('posts').upload(filePath, bytes, { contentType: 'image/jpeg', upsert: false });
      if (uploadErr) throw uploadErr;
      const { error } = await supabase.from('posts').insert({
        user_id: userId,
        image_url: supabase.storage.from('posts').getPublicUrl(filePath).data.publicUrl,
        post_type: 'achievement',
        achievement: { goal: result.goal, week_start: result.week_start },
      });
      if (error) throw error;
      onPosted?.();
    } catch (e) {
      if (filePath) supabase.storage.from('posts').remove([filePath]).catch(() => {});
      console.warn('AchievementModal.post:', e?.message);
      Alert.alert(
        e?.code === '23505' ? 'Conquista já publicada' : 'Não foi possível publicar',
        e?.code === '23505' ? 'Você já postou esta conquista no Nutria.' : 'Tente novamente em instantes.',
      );
    } finally {
      setPosting(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <AchievementShareCard ref={cardRef} result={result} username={username} />
        {/* Versão em formato de post, fora da tela, só para virar imagem ao publicar */}
        <View style={styles.offscreen} pointerEvents="none">
          <AchievementShareCard ref={postCardRef} result={result} username={username} variant="post" />
        </View>
        <TouchableOpacity style={styles.button} onPress={handlePost} disabled={posting || sharing} activeOpacity={0.85} accessibilityRole="button">
          {posting ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
              <Text style={styles.buttonText}>Postar no Nutria</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.buttonAlt} onPress={handleShare} disabled={sharing || posting} activeOpacity={0.85} accessibilityRole="button">
          {sharing ? <ActivityIndicator color={colors.primary} /> : (
            <>
              <Ionicons name="share-outline" size={18} color={colors.primary} />
              <Text style={styles.buttonAltText}>Compartilhar em outro app</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button">
          <Text style={styles.closeText}>Fechar</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop:   { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  button:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: 300, marginTop: 16, paddingVertical: 13, borderRadius: 14, backgroundColor: colors.primary },
  buttonAlt:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: 300, marginTop: 10, paddingVertical: 13, borderRadius: 14, backgroundColor: '#FFFFFF' },
  buttonAltText: { fontFamily: FONTS.bold, fontSize: 15, color: colors.primary },
  offscreen:  { position: 'absolute', left: -2000, top: 0 },
  buttonText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  close:      { marginTop: 8, padding: 10 },
  closeText:  { fontFamily: FONTS.medium, fontSize: 14, color: '#FFFFFF' },
});
