// src/screens/tabs/ProfileTab.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro da função principal.
//
// Fase B: menu hambúrguer com Editar Perfil + Alterar Objetivo + Premium

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, Modal,
  Dimensions, Animated, StatusBar, PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { useUser } from '../../context/UserContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../hooks/useAuth';
import { useFollows } from '../../hooks/useFollows';
import { useStreakValidation } from '../../hooks/useStreakValidation';
import { useAdmin } from '../../hooks/useAdmin';
import { useCountVisibility, HIDDEN_COUNT } from '../../hooks/useCountVisibility';
import { useNoNumbers } from '../../hooks/useNoNumbers';
import StreakLostPopup from '../../components/StreakLostPopup';
import StreakMilestonePopup from '../../components/StreakMilestonePopup';
import StreakPanel from '../../components/StreakPanel';
import NutritionDashboard from '../../components/NutritionDashboard';
import { hasPremiumAccess } from '../../utils/premium';
import GoalsPanel from '../../components/GoalsPanel';
import SavedPostsGrid from '../../components/SavedPostsGrid';
import WeeklyPlateGoal from '../../components/WeeklyPlateGoal';
import DietBadges from '../../components/DietBadges';
import { fetchEncouraged, DEFAULT_GOAL } from '../../utils/weeklyGoals';
import { onPostUpdated } from '../../utils/postEvents';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../supabase';
import { GOAL_LABELS } from '../../utils/caloricCalc';
import { FONTS, SPACING, RADIUS } from '../../theme';

const DEFAULT_AVATAR = require('../../../assets/images/avatar-default.png');

// Grid: 3 colunas sem padding lateral no container
const SCREEN_WIDTH    = Dimensions.get('window').width;
const GRID_GAP        = 2;
const GRID_ITEM_SIZE  = Math.floor((SCREEN_WIDTH - GRID_GAP * 2) / 3);

// ── PostGridItem ──────────────────────────────────────────────────────────────
function PostGridItem({ post, onPress }) {
  const { colors } = useTheme();
  const gridStyles = useMemo(() => makeGridStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={gridStyles.item}
      onPress={() => onPress(post)}
      activeOpacity={0.85}
    >
      <Image source={{ uri: post.image_url }} style={gridStyles.img} resizeMode="cover" />
      {post.post_type === 'recipe' && (
        <View style={gridStyles.recipeBadge}>
          <Ionicons name="book" size={12} color="#FFFFFF" />
        </View>
      )}
      {post.post_type === 'achievement' && (
        <View style={gridStyles.recipeBadge}>
          <Ionicons name="trophy" size={12} color="#FFFFFF" />
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── Abas da grade: Postagens | Salvos (Salvos só existe no próprio perfil) ────
function ProfileGridTabs({ value, onChange }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const tabs = [
    { key: 'posts', label: 'Postagens', icon: 'grid-outline',     iconActive: 'grid' },
    { key: 'saved', label: 'Salvos',    icon: 'bookmark-outline', iconActive: 'bookmark' },
  ];
  return (
    <View style={styles.gridTabs}>
      {tabs.map(t => {
        const active = value === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            style={[styles.gridTab, active && styles.gridTabActive]}
            onPress={() => onChange(t.key)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Ionicons name={active ? t.iconActive : t.icon} size={18} color={active ? colors.primary : colors.textSubtitle} />
            <Text style={[styles.gridTabText, active && styles.gridTabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ── StatColumn ────────────────────────────────────────────────────────────────
function StatColumn({ count, label, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={styles.statItem}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── StreakBadge ───────────────────────────────────────────────────────────────
function StreakBadge({ streak, longest, freezes, onPress }) {
  const { colors } = useTheme();
  const noNumbers = useNoNumbers();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const active = streak > 0;
  const extras = !noNumbers && active
    ? `${longest > streak ? ` · recorde ${longest}` : ''}${freezes > 0 ? ` · ❄️ ${freezes}` : ''}`
    : '';
  return (
    <TouchableOpacity style={[styles.streakRow, !active && styles.streakRowInactive]} onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Ver minha ofensiva">
      <Ionicons name="flame" size={14} color={active ? colors.primary : '#BBBBBB'} />
      <Text style={[styles.streakText, !active && styles.streakTextInactive]}>
        {active
          ? (noNumbers ? 'Em sequência' : `${streak} ${streak === 1 ? 'dia' : 'dias'} em sequência${extras}`)
          : (noNumbers ? 'Poste uma refeição quando quiser' : 'Nenhuma sequência ativa — poste hoje!')}
      </Text>
    </TouchableOpacity>
  );
}

// ── Aba de cima do perfil: Perfil | Progresso ─────────────────────────────────
function SectionTab({ label, icon, active, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity style={[styles.sectionTab, active && styles.sectionTabActive]} onPress={onPress} activeOpacity={0.7} accessibilityRole="tab" accessibilityState={{ selected: active }}>
      <Ionicons name={icon} size={17} color={active ? colors.primary : colors.textSubtitle} />
      <Text style={[styles.sectionTabText, active && { color: colors.primary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── SideDrawer ────────────────────────────────────────────────────────────────
// Drawer totalmente baseado em animação:
//   - Abre com spring ao receber visible=true
//   - Fecha com timing ao receber visible=false
//   - Segue o dedo via PanResponder durante o arrasto
//   - Ao soltar: se passou 30% da largura → fecha; senão → volta
//   - Overlay opacity acompanha translateX interpolado
// CORREÇÃO do menu "deformado" (só os ícones apareciam, sem o fundo branco e sem os títulos):
// a largura da tela é lida UMA vez, quando o arquivo é carregado. Em alguns momentos do Expo Go
// essa leitura vem 0 (ou indefinida), e a gaveta ficava com largura zero — os ícones (tamanho
// fixo) transbordavam e os textos (flex: 1) sumiam. Agora há valores de reserva e um MÍNIMO de
// 270 px para a gaveta, então ela nunca mais colapsa.
const SCREEN_W     = Dimensions.get('window').width || Dimensions.get('screen').width || 360;
const DRAWER_WIDTH = Math.max(Math.round(SCREEN_W * 0.68), 270);   // ~68% da tela, no mínimo 270
const EDGE_HIT_WIDTH = 24;              // área de borda para abrir arrastando
const SNAP_THRESHOLD = DRAWER_WIDTH * 0.3;

function SideDrawer({ visible, onClose, onEditProfile, onDietProfile, onWeeklyGoals, onChangeGoal, onUpdateData, onSettings, onPremium, showPremium, onReportsCenter, isAdmin, onLogout, translateRef }) {
  const { colors } = useTheme();
  const drawerStyles = useMemo(() => makeDrawerStyles(colors), [colors]);
  const translateX = useRef(new Animated.Value(DRAWER_WIDTH)).current;

  // Expõe translateX para o edgePanResponder da tela pai
  useEffect(() => {
    if (translateRef) translateRef.current = translateX;
  }, [translateX]);
  const [mounted, setMounted] = useState(false);

  // Overlay opacity derivado do translateX via interpolation
  // 0 (fechado) → opacity 0 | DRAWER_WIDTH (aberto) → opacity 1
  const overlayOpacity = translateX.interpolate({
    inputRange: [0, DRAWER_WIDTH],
    outputRange: [0.5, 0],
    extrapolate: 'clamp',
  });

  // ── Abre e fecha com animação ─────────────────────────────────────────────
  const animateOpen = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 68,
      friction: 12,
    }).start();
  }, []);

  const animateClose = useCallback((onDone) => {
    Animated.timing(translateX, {
      toValue: DRAWER_WIDTH,
      duration: 200,
      useNativeDriver: true,
    }).start(onDone);
  }, []);

  // Monta o modal ao abrir, desmonta após animação de fechamento
  useEffect(() => {
    if (visible) {
      setMounted(true);
      // Garante que começa do lado de fora antes de animar
      translateX.setValue(DRAWER_WIDTH);
      requestAnimationFrame(() => animateOpen());
    } else if (mounted) {
      animateClose(() => setMounted(false));
    }
  }, [visible]);

  // ── PanResponder — segue o dedo ao fechar (arrastar para direita) ──────────
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),

      onPanResponderMove: (_, g) => {
        // Só direita (fechar): clampeia entre 0 e DRAWER_WIDTH
        const next = Math.max(0, Math.min(DRAWER_WIDTH, g.dx));
        translateX.setValue(next);
      },

      onPanResponderRelease: (_, g) => {
        if (g.dx > SNAP_THRESHOLD || g.vx > 0.5) {
          animateClose(() => onClose());
        } else {
          animateOpen();
        }
      },

      onPanResponderTerminate: () => { animateOpen(); },
    })
  ).current;

  if (!mounted) return null;

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={() => animateClose(() => onClose())}>
      <View style={drawerStyles.root} pointerEvents="box-none">
        {/* Overlay — opacidade derivada da posição do drawer */}
        <Animated.View style={[drawerStyles.overlay, { opacity: overlayOpacity }]}
          pointerEvents="auto"
        >
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => animateClose(() => onClose())}
          />
        </Animated.View>

        {/* Painel — recebe o PanResponder */}
        <Animated.View
          style={[drawerStyles.panel, { transform: [{ translateX }] }]}
          {...panResponder.panHandlers}
        >
          {/* Itens do menu */}
          <TouchableOpacity style={drawerStyles.item} onPress={onEditProfile}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="person-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Editar Perfil</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onDietProfile}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="restaurant-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Perfil alimentar</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onWeeklyGoals}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="trophy-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Metas da semana</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onChangeGoal}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="flag-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Alterar Objetivo</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onUpdateData}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="calculator-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Atualizar meus dados</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onSettings}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="settings-outline" size={20} color={colors.textStrong} />
            </View>
            <Text style={drawerStyles.itemText}>Configurações</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>

          {/* "Assinar Premium": só aparece para quem AINDA não tem acesso aos recursos Premium */}
          {showPremium && (
            <>
              <View style={drawerStyles.divider} />
              <TouchableOpacity style={drawerStyles.item} onPress={onPremium}>
                <View style={[drawerStyles.itemIcon, { backgroundColor: '#F3EEFF' }]}>
                  <Ionicons name="diamond-outline" size={20} color="#7C3AED" />
                </View>
                <Text style={[drawerStyles.itemText, { color: '#7C3AED' }]}>Assinar Premium</Text>
                <Ionicons name="chevron-forward" size={16} color="#7C3AED" style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
            </>
          )}

          {/* Central de Denúncias — visível só para administradores */}
          {isAdmin && (
            <>
              <View style={drawerStyles.divider} />
              <TouchableOpacity style={drawerStyles.item} onPress={onReportsCenter}>
                <View style={[drawerStyles.itemIcon, { backgroundColor: '#FDE9E1' }]}>
                  <Ionicons name="shield-outline" size={20} color={colors.primary} />
                </View>
                <Text style={drawerStyles.itemText}>Central de Denúncias</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textSubtitle} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
            </>
          )}

          <View style={drawerStyles.divider} />

          <TouchableOpacity style={drawerStyles.item} onPress={onLogout}>
            <View style={drawerStyles.itemIcon}>
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
            </View>
            <Text style={[drawerStyles.itemText, { color: colors.danger }]}>Sair da conta</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ── ProfileTab ────────────────────────────────────────────────────────────────
export default function ProfileTab({ navigation }) {
  const { profile, session } = useUser();
  const { colors }            = useTheme();
  const styles     = useMemo(() => makeStyles(colors), [colors]);
  const gridStyles = useMemo(() => makeGridStyles(colors), [colors]);
  const { signOut }           = useAuth();
  const { fetchFollowCounts } = useFollows(session?.user?.id);
  const { validateStreak, showStreakPopup, popupKind, freezesLeft, cheers, dismissStreakPopup, milestone, dismissMilestone } = useStreakValidation();
  const route = useRoute();
  // Abas de cima: 'profile' (perfil, posts e salvos) ou 'progress' (ofensiva, metas e conquistas)
  const [section, setSection] = useState('profile');
  useEffect(() => {
    if (route.params?.profileSection) setSection(route.params.profileSection);
  }, [route.params?.profileNonce]);
  const { isAdmin } = useAdmin();
  const { viewerHides } = useCountVisibility();
  const noNumbers = useNoNumbers();

  const [userPosts,    setUserPosts]    = useState([]);
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 });
  const [postsLoading, setPostsLoading] = useState(true);
  const [menuOpen,     setMenuOpen]     = useState(false);
  const [gridTab,      setGridTab]      = useState('posts');   // 'posts' | 'saved'
  // Cartão da meta no topo do perfil: o usuário pode fechar; a escolha fica guardada por conta.
  // undefined = ainda lendo do aparelho (não mostra para não piscar).
  const [goalCardClosed, setGoalCardClosed] = useState(undefined);
  const [loadMoreTick, setLoadMoreTick] = useState(0);        // pede mais itens aos "Salvos"
  const lastLoadMoreAt = useRef(0);
  const profilePostsChannelRef = useRef(null);

  // ── Cartão da meta: fechado ou não, guardado por conta no aparelho ─────────
  const goalCardKey = `@nutria/goal-card-closed:${session?.user?.id}`;
  useEffect(() => {
    if (!session?.user?.id) return;
    let alive = true;
    AsyncStorage.getItem(goalCardKey)
      .then((v) => { if (alive) setGoalCardClosed(v === '1'); })
      .catch(() => { if (alive) setGoalCardClosed(false); });   // sem leitura: mostra o cartão
    return () => { alive = false; };
  }, [goalCardKey, session?.user?.id]);

  // ── Tipo da meta semanal (profiles.weekly_goal) ──────────────────────────────
  const goalKey = profile?.weekly_goal ?? DEFAULT_GOAL;
  const [encouraged, setEncouraged] = useState(0);   // posts de outras pessoas incentivados na semana

  // A meta "Incentivar" depende de curtidas/reações/comentários: relê ao escolher a meta
  useEffect(() => {
    const uid = session?.user?.id;
    if (goalKey !== 'encourage' || !uid) return;
    let alive = true;
    fetchEncouraged(uid).then((n) => { if (alive) setEncouraged(n); }).catch(() => {});
    return () => { alive = false; };
  }, [goalKey, session?.user?.id]);

  const handleCloseGoalCard = useCallback(() => {
    setGoalCardClosed(true);
    AsyncStorage.setItem(goalCardKey, '1').catch(() => {});
  }, [goalCardKey]);

  // Perto do fim da rolagem, na aba Salvos: pede a próxima página (no máx. 1 pedido a cada 0,6 s)
  const handleScroll = useCallback((e) => {
    if (gridTab !== 'saved') return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const nearEnd = layoutMeasurement.height + contentOffset.y >= contentSize.height - 400;
    const now = Date.now();
    if (nearEnd && now - lastLoadMoreAt.current > 600) {
      lastLoadMoreAt.current = now;
      setLoadMoreTick(t => t + 1);
    }
  }, [gridTab]);

  useEffect(() => {
    if (!session?.user?.id) return;
    fetchUserPosts(session.user.id);
    loadFollowCounts(session.user.id);
    validateStreak();
  }, [session?.user?.id]);

  // ── Realtime: novos posts próprios aparecem no grid sem recarregar ─────────
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;

    if (profilePostsChannelRef.current) {
      supabase.removeChannel(profilePostsChannelRef.current);
      profilePostsChannelRef.current = null;
    }

    const channel = supabase
      .channel('profile_posts_' + uid)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'posts',
        filter: 'user_id=eq.' + uid,
      }, (payload) => {
        setUserPosts(prev =>
          prev.some(p => p.id === payload.new.id) ? prev : [payload.new, ...prev]
        );
      })
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'posts',
        filter: 'user_id=eq.' + uid,
      }, (payload) => {
        // Post editado (aqui ou em outro aparelho): atualiza os campos que o perfil usa
        setUserPosts(prev => prev.map(p => (p.id === payload.new.id ? { ...p, ...payload.new } : p)));
      })
      .on('postgres_changes', {
        event: 'DELETE', schema: 'public', table: 'posts',
        filter: 'user_id=eq.' + uid,
      }, (payload) => {
        setUserPosts(prev => prev.filter(p => p.id !== payload.old.id));
      })
      .subscribe();
    profilePostsChannelRef.current = channel;
    return () => supabase.removeChannel(channel);
  }, [session?.user?.id]);

  // Post editado em qualquer tela (feed, detalhe, grupos): o PostCard avisa direto, então a
  // meta da semana atualiza na hora, mesmo sem trocar de tela nem depender do realtime.
  useEffect(() => onPostUpdated((updated) => {
    setUserPosts(prev => prev.map(p => (p.id === updated.id ? { ...p, ...updated } : p)));
  }), []);

  // ── Recarrega ao focar a aba — rede de segurança ──────────────────────────
  useFocusEffect(
    useCallback(() => {
      const uid = session?.user?.id;
      if (uid) {
        fetchUserPosts(uid);
        loadFollowCounts(uid);
      }
    }, [session?.user?.id])
  );

  const fetchUserPosts = async (userId) => {
    setPostsLoading(true);
    const { data } = await supabase
      .from('posts')
      .select('id, image_url, likes_count, created_at, food_groups, meal_type, post_type')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    setUserPosts(data ?? []);
    setPostsLoading(false);
  };

  const loadFollowCounts = async (userId) => {
    const counts = await fetchFollowCounts(userId);
    setFollowCounts(counts);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    Alert.alert('Sair da conta', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: async () => await signOut() },
    ]);
  };

  const handlePremium = () => {
    setMenuOpen(false);
    Alert.alert('Em breve', 'Tela Premium chegando na próxima entrega!');
  };

  const handleChangeGoal = () => {
    setMenuOpen(false);
    navigation?.navigate('Goal', { editMode: true });
  };

  const handleUpdateData = () => {
    setMenuOpen(false);
    navigation?.navigate('CaloricData', { editMode: true });
  };

  const handleEditProfile = () => {
    setMenuOpen(false);
    navigation?.navigate('EditProfile');
  };

  const handleReportsCenter = () => {
    setMenuOpen(false);
    navigation?.navigate('ReportsCenter');
  };

  const handleDietProfile = () => {
    setMenuOpen(false);
    navigation?.navigate('DietProfile');
  };

  const handleWeeklyGoals = () => {
    setMenuOpen(false);
    setSection('progress');
  };

  const handleSettings = () => {
    setMenuOpen(false);
    navigation?.navigate('Settings');
  };

  const streak  = profile?.streak ?? 0;
  const userId  = session?.user?.id;
  const goalLabel = GOAL_LABELS[profile?.goal] ?? '—';

  // ── PanResponder da borda direita — abre o drawer arrastando ───────────────
  // translateX do drawer é acessado via ref para não precisar de estado extra
  const drawerTranslateRef = useRef(null);

  const edgePanResponder = useRef(
    PanResponder.create({
      // Inicia apenas se o toque começou nos últimos EDGE_HIT_WIDTH px
      onStartShouldSetPanResponder: (e) => {
        const x = e.nativeEvent.pageX;
        return x > SCREEN_W - EDGE_HIT_WIDTH;
      },
      onMoveShouldSetPanResponder: (e, g) => {
        const x = e.nativeEvent.pageX;
        return x > SCREEN_W - EDGE_HIT_WIDTH * 3 && g.dx < -8;
      },

      onPanResponderGrant: () => {
        // Abre o modal montando o drawer antes do movimento
        setMenuOpen(true);
      },

      onPanResponderMove: (_, g) => {
        // dx é negativo (para esquerda), converte para translateX positivo
        if (drawerTranslateRef.current) {
          const next = Math.max(0, Math.min(DRAWER_WIDTH, DRAWER_WIDTH + g.dx));
          drawerTranslateRef.current.setValue(next);
        }
      },

      onPanResponderRelease: (_, g) => {
        if (g.dx < -SNAP_THRESHOLD || g.vx < -0.5) {
          // Abriu suficiente → snapa para aberto
          if (drawerTranslateRef.current) {
            Animated.spring(drawerTranslateRef.current, {
              toValue: 0, useNativeDriver: true, tension: 68, friction: 12,
            }).start();
          }
        } else {
          // Não abriu suficiente → fecha
          setMenuOpen(false);
        }
      },
    })
  ).current;

  return (
    <View style={styles.container} {...edgePanResponder.panHandlers}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        onScroll={handleScroll}
        scrollEventThrottle={200}
      >
        {/* ── Abas: Perfil | Progresso ──────────────────────────────────── */}
        <View style={styles.sectionTabs}>
          <SectionTab label="Perfil" icon="person-outline" active={section === 'profile'} onPress={() => setSection('profile')} />
          <SectionTab label="Progresso" icon="trophy-outline" active={section === 'progress'} onPress={() => setSection('progress')} />
        </View>

        {/* ── Header com hambúrguer ─────────────────────────────────────── */}
        <View style={styles.topBar}>
          <Text style={styles.topBarTitle}>@{profile?.username ?? '...'}</Text>
          <TouchableOpacity onPress={() => setMenuOpen(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="menu-outline" size={28} color={colors.textStrong} />
          </TouchableOpacity>
        </View>

        {section === 'profile' && (
        <>
        {/* ── Avatar + stats ────────────────────────────────────────────── */}
        <View style={styles.profileHeader}>
          <TouchableOpacity onPress={handleEditProfile} activeOpacity={0.85}>
            <View>
              <Image
                source={profile?.avatar_url ? { uri: profile.avatar_url } : DEFAULT_AVATAR}
                style={styles.avatar}
              />
              {/* Badge de editar sobre o avatar */}
              <View style={styles.avatarEditBadge}>
                <Ionicons name="camera" size={12} color="#FFF" />
              </View>
            </View>
          </TouchableOpacity>
          <View style={styles.statsRow}>
            <StatColumn count={noNumbers ? HIDDEN_COUNT : userPosts.length} label="Posts" />
            <StatColumn
              count={viewerHides ? HIDDEN_COUNT : followCounts.followers}
              label="Seguidores"
              onPress={() => navigation.navigate('FollowList', { userId, type: 'followers', username: profile?.username ?? '' })}
            />
            <StatColumn
              count={viewerHides ? HIDDEN_COUNT : followCounts.following}
              label="Seguindo"
              onPress={() => navigation.navigate('FollowList', { userId, type: 'following', username: profile?.username ?? '' })}
            />
          </View>
        </View>

        {/* ── Info ──────────────────────────────────────────────────────── */}
        <View style={styles.infoBlock}>
          {profile?.full_name ? (
            <Text style={styles.fullName}>{profile.full_name}</Text>
          ) : null}
          <DietBadges diets={profile?.diets} profile style={{ marginBottom: 6 }} />
          <StreakBadge streak={streak} longest={profile?.longest_streak ?? 0} freezes={profile?.streak_freezes ?? 0} onPress={() => setSection('progress')} />
          <Text style={styles.goalText}>
            <Text style={styles.goalLabel}>Objetivo: </Text>{goalLabel}
          </Text>
          {!noNumbers && profile?.calorie_target > 0 && (
            <Text style={styles.calorieText}>
              Meta: <Text style={styles.calorieValue}>{profile.calorie_target} kcal/dia</Text>
            </Text>
          )}
        </View>



        {/* ── Meta da semana: variedade no prato ───────────────────────── */}
        {/* O cartão do topo some quando está fechado ou quando a aba Metas já mostra a meta */}
        {goalCardClosed === false && (
          <WeeklyPlateGoal
            goalKey={goalKey}
            posts={userPosts}
            encouraged={encouraged}
            onDismiss={handleCloseGoalCard}
            onSeeGoals={() => setSection('progress')}
          />
        )}

        {/* ── Grid de posts / salvos ────────────────────────────────────── */}
        <ProfileGridTabs value={gridTab} onChange={setGridTab} />

        {gridTab === 'saved' ? (
          <SavedPostsGrid navigation={navigation} userId={session?.user?.id} loadMoreTick={loadMoreTick} />
        ) : postsLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
        ) : userPosts.length === 0 ? (
          <View style={styles.noPostsContainer}>
            <Ionicons name="camera-outline" size={40} color={colors.lightGray} />
            <Text style={styles.noPostsText}>Nenhuma postagem ainda.</Text>
          </View>
        ) : (
          // Sem paddingHorizontal no container — GRID_ITEM_SIZE calculado sobre SCREEN_WIDTH inteiro
          <View style={gridStyles.grid}>
            {userPosts.map(post => (
              <PostGridItem
                key={post.id}
                post={post}
                onPress={(p) => navigation.navigate('PostDetail', { postId: p.id })}
              />
            ))}
          </View>
        )}
        </>
        )}

        {section === 'progress' && (
          <View style={{ paddingTop: SPACING.md }}>
            {/* Dashboard de nutrição (Premium): fica no topo da aba, acima da Ofensiva (calendário, metas e conquistas) */}
            <NutritionDashboard />
            <StreakPanel />
            <GoalsPanel onPosted={() => navigation.navigate('TabsRoot', { refresh: Date.now(), switchTab: 'feed', switchNonce: Date.now() })} />
          </View>
        )}
      </ScrollView>

      {/* ── Menu hambúrguer ───────────────────────────────────────────────── */}
      <SideDrawer
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onEditProfile={handleEditProfile}
        onDietProfile={handleDietProfile}
        onWeeklyGoals={handleWeeklyGoals}
        onChangeGoal={handleChangeGoal}
        onUpdateData={handleUpdateData}
        onSettings={handleSettings}
        onPremium={handlePremium}
        showPremium={!hasPremiumAccess(profile)}
        onReportsCenter={handleReportsCenter}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        translateRef={drawerTranslateRef}
      />

      {/* ── Popup de streak perdida ───────────────────────────────────────── */}
      <StreakLostPopup visible={showStreakPopup} kind={popupKind} freezesLeft={freezesLeft} cheers={cheers} onDismiss={dismissStreakPopup} />
      <StreakMilestonePopup milestone={milestone} onDismiss={dismissMilestone} />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.background },

  topBar:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingTop: SPACING.md, paddingBottom: SPACING.xs },
  topBarTitle:  { fontFamily: FONTS.bold, fontSize: 17, color: colors.textStrong },
  sectionTabs:  { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  sectionTab:   { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  sectionTabActive: { borderBottomColor: colors.primary },
  sectionTabText: { fontFamily: FONTS.bold, fontSize: 14, color: colors.textSubtitle },

  profileHeader:{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm, gap: SPACING.lg },
  avatar:       { width: 86, height: 86, borderRadius: 43, borderWidth: 3, borderColor: colors.primary, backgroundColor: colors.lightGray },
  avatarEditBadge: { position: 'absolute', bottom: 2, right: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background },
  statsRow:     { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly' },
  statItem:     { alignItems: 'center' },
  statCount:    { fontFamily: FONTS.bold, fontSize: 18, color: colors.textStrong },
  statLabel:    { fontFamily: FONTS.regular, fontSize: 12, color: colors.textSubtitle, marginTop: 2 },

  infoBlock:    { paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm },
  fullName:     { fontFamily: FONTS.bold, fontSize: 16, color: colors.textStrong, marginBottom: 2 },
  streakRow:    { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  streakRowInactive: { opacity: 0.55 },
  streakText:   { fontFamily: FONTS.medium, fontSize: 13, color: colors.primary },
  streakTextInactive: { fontFamily: FONTS.regular, fontSize: 13, color: '#BBBBBB' },
  goalText:     { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle, marginBottom: 2 },
  goalLabel:    { fontFamily: FONTS.bold, color: colors.textStrong },
  calorieText:  { fontFamily: FONTS.regular, fontSize: 13, color: colors.textSubtitle },
  calorieValue: { fontFamily: FONTS.bold, color: colors.primary },

  // Banner Premium — sempre visível, cor roxa de destaque
  premiumBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: SPACING.md, marginBottom: SPACING.md, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#F3EEFF', borderWidth: 1, borderColor: '#DDD6FE' },
  premiumTitle:  { fontFamily: FONTS.medium, fontSize: 13, color: '#7C3AED' },

  sectionTitle:     { fontFamily: FONTS.bold, fontSize: 15, color: colors.textStrong, textAlign: 'center', marginBottom: SPACING.sm },
  gridTabs:         { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.lightGray, marginBottom: 2 },
  gridTab:          { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  gridTabActive:    { borderBottomColor: colors.primary },
  gridTabText:      { fontFamily: FONTS.medium, fontSize: 13, color: colors.textSubtitle },
  gridTabTextActive:{ fontFamily: FONTS.bold, color: colors.primary },
  noPostsContainer: { alignItems: 'center', paddingVertical: SPACING.xl, gap: 8 },
  noPostsText:      { fontFamily: FONTS.regular, fontSize: 14, color: colors.textSubtitle },
});

const makeGridStyles = (colors) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  item: { width: GRID_ITEM_SIZE, height: GRID_ITEM_SIZE },
  img:  { width: '100%', height: '100%', backgroundColor: colors.lightGray },
  recipeBadge: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
});

const makeDrawerStyles = (colors) => StyleSheet.create({
  root:          { ...StyleSheet.absoluteFillObject, zIndex: 999 },
  overlay:       { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
  panel:         {
    position: 'absolute', top: 0, bottom: 0, right: 0,
    width: DRAWER_WIDTH,
    minWidth: 270,
    backgroundColor: colors.surface || '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 24,
    paddingTop: 72,
    paddingBottom: 40,
  },
  divider:         { height: 1, backgroundColor: colors.lightGray, marginVertical: 4, marginHorizontal: 20 },
  item:            { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 20, gap: 14 },
  itemIcon:        { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.lightGray, alignItems: 'center', justifyContent: 'center' },
  itemText:        { fontFamily: FONTS.medium, fontSize: 14, color: colors.textStrong, flex: 1 },
  itemPremium:     { backgroundColor: '#3A1C9C', marginHorizontal: 12, marginVertical: 4, borderRadius: 14, paddingHorizontal: 8 },
  itemTextPremium: { fontFamily: FONTS.bold, fontSize: 14, color: '#FFF', flex: 1 },
});
