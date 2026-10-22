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
import { FONTS } from '../theme';

export default function AchievementModal({ result, username, onClose }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const cardRef = useRef(null);
  const [sharing, setSharing] = useState(false);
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

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <AchievementShareCard ref={cardRef} result={result} username={username} />
        <TouchableOpacity style={styles.button} onPress={handleShare} disabled={sharing} activeOpacity={0.85} accessibilityRole="button">
          {sharing ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <Ionicons name="share-outline" size={18} color="#FFFFFF" />
              <Text style={styles.buttonText}>Compartilhar</Text>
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
  buttonText: { fontFamily: FONTS.bold, fontSize: 15, color: '#FFFFFF' },
  close:      { marginTop: 8, padding: 10 },
  closeText:  { fontFamily: FONTS.medium, fontSize: 14, color: '#FFFFFF' },
});
