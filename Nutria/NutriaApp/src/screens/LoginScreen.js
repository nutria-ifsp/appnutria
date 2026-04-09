// src/screens/LoginScreen.js
//
// Equivalente ao HTML:
//   <section class="screen auth-screen" id="login-screen">
//
// MVP: apenas e-mail + senha via Supabase.
// Navegação:
//   Login OK  → CaloricData
//   "Cadastre-se" → Register

import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

export default function LoginScreen({ navigation }) {
  const { loading, error, clearError, signInWithEmail } = useAuth();

  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) return;
    // Não navegamos manualmente após o login.
    // O UserContext atualiza session+profile, o App.js detecta a mudança
    // e troca automaticamente para o grupo correto (onboarding ou MainApp).
    await signInWithEmail(email, password);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* ── Logo ──────────────────────────────────────────────────── */}
          {/*
              HTML: .logo-container img → max-width: 250px, margin-bottom: 24px
          */}
          <Image
            source={{ uri: 'https://i.imgur.com/pPL5jeX.png' }}
            style={styles.logo}
            resizeMode="contain"
          />

          {/* ── Campo: e-mail ─────────────────────────────────────────── */}
          {/*
              HTML: <input type="text" placeholder="Nome de usuário ou e-mail">
              .form-group input → padding: 14px, border: 1px solid #ccc,
                                  border-radius: 8px, font-size: 1rem
          */}
          <View style={styles.formGroup}>
            <TextInput
              style={styles.input}
              placeholder="E-mail"
              placeholderTextColor={COLORS.textSubtitle}
              value={email}
              onChangeText={(t) => { setEmail(t); clearError(); }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
            />
          </View>

          {/* ── Campo: senha com toggle de visibilidade ───────────────── */}
          {/*
              HTML: <input type="password" placeholder="Senha">
          */}
          <View style={styles.formGroup}>
            <View style={styles.inputWrapper}>
              <TextInput
                style={[styles.input, styles.inputWithIcon]}
                placeholder="Senha"
                placeholderTextColor={COLORS.textSubtitle}
                value={password}
                onChangeText={(t) => { setPassword(t); clearError(); }}
                secureTextEntry={!showPass}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPass(v => !v)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={showPass ? 'eye-off-outline' : 'eye-outline'}
                  size={22}
                  color={COLORS.textSubtitle}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Erro inline ───────────────────────────────────────────── */}
          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* ── Botão Entrar ──────────────────────────────────────────── */}
          {/*
              HTML: <button class="btn btn-primary">Entrar</button>
              .btn-primary → background: #FE4A01, color: #FFF, font-weight: 700
          */}
          <View style={styles.formGroup}>
            <TouchableOpacity
              style={[styles.btn, styles.btnPrimary, loading && styles.btnDisabled]}
              onPress={handleLogin}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color={COLORS.background} size="small" />
                : <Text style={styles.btnPrimaryText}>Entrar</Text>
              }
            </TouchableOpacity>
          </View>

          {/* ── Divisor ───────────────────────────────────────────────── */}
          {/*
              HTML: <p class="divider">ou</p>
              .divider → margin: 24px 0, font-weight: 700
          */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>ou</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ── Footer: link para cadastro ────────────────────────────── */}
          {/*
              HTML: <p class="auth-footer">
                      Não tem uma conta? <a href="#">Cadastre-se</a>
                    </p>
              .auth-footer a → color: #FE4A01, font-weight: 700
          */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Não tem uma conta? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.footerLink}>Cadastre-se</Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  // .screen.auth-screen → justify-content: center, align-items: center, padding: 24px
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
  },

  // .logo-container img → max-width: 250px, margin-bottom: 24px
  logo: {
    width: 220,
    height: 88,
    marginBottom: SPACING.xl,
  },

  // .form-group → width: 100%, max-width: 320px, margin-bottom: 16px
  formGroup: {
    width: '100%',
    maxWidth: 320,
    marginBottom: SPACING.md,
  },

  // .form-group input → padding: 14px, border: 1px solid #ccc, border-radius: 8px
  input: {
    width: '100%',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: RADIUS.sm,
    fontSize: 16,
    fontFamily: FONTS.regular,
    color: COLORS.textStrong,
    backgroundColor: COLORS.background,
  },
  inputWrapper: {
    position: 'relative',
  },
  inputWithIcon: {
    paddingRight: 48,
  },
  eyeBtn: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },

  // Erro inline
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
    maxWidth: 320,
    marginBottom: SPACING.sm,
    backgroundColor: '#FFF0EE',
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.danger,
  },
  errorText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.danger,
    flex: 1,
  },

  // .btn → padding: 14px 24px, border-radius: 12px, font-size: 1rem, font-weight: 700
  btn: {
    width: '100%',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },

  // .btn-primary → background: #FE4A01, color: #FFF
  btnPrimary: {
    backgroundColor: COLORS.primary,
  },
  btnPrimaryText: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.background,
  },

  // .divider → margin: 24px 0, font-weight: 700
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    marginVertical: SPACING.lg,
    gap: SPACING.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#CCCCCC',
  },
  dividerText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textSubtitle,
  },

  // .auth-footer → margin-top: 24px
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.textSubtitle,
  },
  // .auth-footer a → color: #FE4A01, font-weight: 700
  footerLink: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.primary,
  },
});
