// src/components/CheerModal.js
//
// "Torcer": escolhe uma mensagem curta de apoio e manda para a pessoa. Aparece no perfil de quem a pessoa
// segue e na lista de membros dos grupos.

import React, { useState, useEffect, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { CHEER_MESSAGES, sendCheer, cheeredToday } from '../utils/cheers';
import { FONTS } from '../theme';

// recipient: { id, username } ou null (fechado)
export default function CheerModal({ recipient, senderId, onClose }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [busyKey, setBusyKey] = useState(null);
  const [sent, setSent] = useState(false);
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!recipient || !senderId) return;
    setSent(false);
    setInfo('');
    cheeredToday(senderId, recipient.id).then(done => {
      if (done) setInfo('Você já mandou uma torcida para essa pessoa hoje. Amanhã tem mais!');
    });
  }, [recipient, senderId]);

  if (!recipient) return null;

  const handlePick = async (key) => {
    if (busyKey || sent || info) return;
    setBusyKey(key);
    const res = await sendCheer(senderId, recipient.id, key);
    setBusyKey(null);
    if (res.ok) {
      setSent(true);
      setTimeout(onClose, 1300);
    } else {
      setInfo(res.message);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          {sent ? (
            <View style={styles.done}>
              <Text style={styles.doneEmoji}>💚</Text>
              <Text style={styles.doneTitle}>Torcida enviada!</Text>
              <Text style={styles.doneText}>@{recipient.username} vai receber o seu incentivo.</Text>
            </View>
          ) : (
            <>
              <Text style={styles.title}>Torcer por @{recipient.username}</Text>
              <Text style={styles.subtitle}>Escolha uma mensagem de apoio.</Text>
              {!!info && <Text style={styles.info}>{info}</Text>}
              {CHEER_MESSAGES.map(m => (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.option, (!!info || (busyKey && busyKey !== m.key)) && styles.optionOff]}
                  onPress={() => handlePick(m.key)}
                  disabled={!!info || !!busyKey}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Text style={styles.optionText}>{m.text}</Text>
                  {busyKey === m.key && <ActivityIndicator color={colors.primary} />}
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.cancel} onPress={onClose} accessibilityRole="button">
                <Text style={styles.cancelText}>Fechar</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop:   { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:      { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  handle:     { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lightGray, alignSelf: 'center', marginBottom: 14 },
  title:      { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  subtitle:   { fontFamily: FONTS.regular, fontSize: 13.5, color: colors.textSubtitle, marginTop: 2, marginBottom: 12 },
  info:       { fontFamily: FONTS.medium, fontSize: 13.5, lineHeight: 19, color: colors.primary, marginBottom: 10 },
  option:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.lightGray, marginBottom: 8 },
  optionOff:  { opacity: 0.45 },
  optionText: { fontFamily: FONTS.medium, fontSize: 15, color: colors.textStrong },
  cancel:     { alignItems: 'center', paddingVertical: 12 },
  cancelText: { fontFamily: FONTS.medium, fontSize: 14, color: colors.textSubtitle },
  done:       { alignItems: 'center', paddingVertical: 24 },
  doneEmoji:  { fontSize: 44 },
  doneTitle:  { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong, marginTop: 8 },
  doneText:   { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle, marginTop: 4, textAlign: 'center' },
});
