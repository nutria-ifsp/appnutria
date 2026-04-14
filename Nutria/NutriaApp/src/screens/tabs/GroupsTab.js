// src/screens/tabs/GroupsTab.js

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme';

const GROUP_LANDING_IMAGE = 'https://images.pexels.com/photos/3184292/pexels-photo-3184292.jpeg?auto=compress&cs=tinysrgb&w=1200';
const DEFAULT_GROUP_IMAGE = 'https://i.imgur.com/lOsEl90.png';

function PressableScale({ style, onPress, children, disabled = false }) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue) => {
    Animated.timing(scale, {
      toValue,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <TouchableOpacity
        style={{ width: '100%' }}
        onPress={onPress}
        onPressIn={() => !disabled && animateTo(0.985)}
        onPressOut={() => animateTo(1)}
        activeOpacity={0.92}
        disabled={disabled}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

function SegmentedField({ label, value, options, onChange }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.segmentWrap}>
        {options.map(option => {
          const selected = value === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.segmentButton, selected && styles.segmentButtonSelected]}
              onPress={() => onChange(option.value)}
              activeOpacity={0.85}
            >
              <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function GroupsTab() {
  const [subView, setSubView] = useState('initial');
  const [groupName, setGroupName] = useState('');
  const [privacy, setPrivacy] = useState('public');
  const [needsApproval, setNeedsApproval] = useState('yes');
  const [boostAsBusiness, setBoostAsBusiness] = useState('no');
  const [showCreateSuccess, setShowCreateSuccess] = useState(false);
  const [createdGroupName, setCreatedGroupName] = useState('');
  const [createError, setCreateError] = useState('');

  const [joinStep, setJoinStep] = useState('search'); // 'search' | 'code'
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState('');
  const [groupKey, setGroupKey] = useState('');
  const [showJoinResult, setShowJoinResult] = useState(false);
  const [showJoinStatus, setShowJoinStatus] = useState(false);
  const [joinRequestSent, setJoinRequestSent] = useState(false);
  const [joinError, setJoinError] = useState('');

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslateY = useRef(new Animated.Value(20)).current;
  const actionStagger = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;
  const createSuccessAnim = useRef(new Animated.Value(0)).current;
  const createErrorAnim = useRef(new Animated.Value(0)).current;
  const searchErrorAnim = useRef(new Animated.Value(0)).current;
  const joinErrorAnim = useRef(new Animated.Value(0)).current;
  const joinResultAnim = useRef(new Animated.Value(0)).current;
  const joinResultFadeAnim = useRef(new Animated.Value(1)).current;
  const joinStatusAnim = useRef(new Animated.Value(0)).current;
  const joinStatusProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    cardOpacity.setValue(0);
    cardTranslateY.setValue(20);

    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cardTranslateY, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [cardOpacity, cardTranslateY, subView]);

  useEffect(() => {
    if (subView !== 'initial') return;

    actionStagger.forEach(v => v.setValue(0));
    Animated.stagger(
      85,
      actionStagger.map(v =>
        Animated.timing(v, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      )
    ).start();
  }, [actionStagger, subView]);

  useEffect(() => {
    if (showCreateSuccess) {
      createSuccessAnim.setValue(0);
      Animated.spring(createSuccessAnim, {
        toValue: 1,
        damping: 13,
        stiffness: 170,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
      return;
    }

    createSuccessAnim.setValue(0);
  }, [createSuccessAnim, showCreateSuccess]);

  useEffect(() => {
    if (createError) {
      createErrorAnim.setValue(0);
      Animated.spring(createErrorAnim, {
        toValue: 1,
        damping: 14,
        stiffness: 180,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
      return;
    }

    createErrorAnim.setValue(0);
  }, [createError, createErrorAnim]);

  useEffect(() => {
    if (searchError) {
      searchErrorAnim.setValue(0);
      Animated.spring(searchErrorAnim, {
        toValue: 1,
        damping: 14,
        stiffness: 180,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
      return;
    }

    searchErrorAnim.setValue(0);
  }, [searchError, searchErrorAnim]);

  useEffect(() => {
    if (joinError) {
      joinErrorAnim.setValue(0);
      Animated.spring(joinErrorAnim, {
        toValue: 1,
        damping: 14,
        stiffness: 180,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
      return;
    }

    joinErrorAnim.setValue(0);
  }, [joinError, joinErrorAnim]);

  useEffect(() => {
    if (showJoinStatus) {
      Animated.timing(joinResultFadeAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (showJoinResult) {
      joinResultFadeAnim.setValue(1);
    }
  }, [showJoinStatus, showJoinResult, joinResultFadeAnim]);

  useEffect(() => {
    if (!showJoinStatus) {
      joinStatusProgress.setValue(0);
      return;
    }

    joinStatusProgress.setValue(0);
    const progressAnimation = Animated.timing(joinStatusProgress, {
      toValue: 1,
      duration: 2500,
      easing: Easing.linear,
      useNativeDriver: false,
    });

    progressAnimation.start(({ finished }) => {
      if (finished) {
        setShowJoinStatus(false);
        setShowJoinResult(true);
      }
    });

    return () => {
      progressAnimation.stop();
    };
  }, [joinStatusProgress, showJoinStatus]);

  useEffect(() => {
    if (subView !== 'join') {
      joinResultAnim.setValue(0);
      joinStatusAnim.setValue(0);
      return;
    }

    if (showJoinResult && !showJoinStatus) {
      joinStatusAnim.setValue(0);
      joinResultAnim.setValue(0);
      Animated.spring(joinResultAnim, {
        toValue: 1,
        damping: 14,
        stiffness: 170,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
      return;
    }

    if (showJoinStatus) {
      joinResultAnim.setValue(0);
      joinStatusAnim.setValue(0);
      Animated.spring(joinStatusAnim, {
        toValue: 1,
        damping: 13,
        stiffness: 170,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
      return;
    }

    joinResultAnim.setValue(0);
    joinStatusAnim.setValue(0);
  }, [joinResultAnim, joinStatusAnim, showJoinResult, showJoinStatus, subView]);

  useEffect(() => {
    if (showJoinStatus) {
      const timer = setTimeout(() => {
        setShowJoinStatus(false);
        setShowJoinResult(true);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [showJoinStatus]);

  const getStaggerStyle = (index) => {
    const value = actionStagger[index];
    return {
      opacity: value,
      transform: [
        {
          translateY: value.interpolate({
            inputRange: [0, 1],
            outputRange: [20, 0],
          }),
        },
      ],
    };
  };

  const joinResultStyle = {
    opacity: joinResultAnim,
    transform: [
      {
        translateY: joinResultAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [16, 0],
        }),
      },
      {
        scale: joinResultAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.98, 1],
        }),
      },
    ],
  };

  const joinStatusStyle = {
    opacity: joinStatusAnim,
    transform: [
      {
        translateY: joinStatusAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [16, 0],
        }),
      },
      {
        scale: joinStatusAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.985, 1],
        }),
      },
    ],
  };

  const groupPreview = useMemo(
    () => ({
      name: 'Time Swift',
      description: 'Grupo privado. Peça permissão para entrar.',
      requiresApproval: true,
    }),
    []
  );

  const resetJoinFlow = () => {
    setJoinStep('search');
    setSearchQuery('');
    setSearchError('');
    setGroupKey('');
    setShowJoinResult(false);
    setShowJoinStatus(false);
    setJoinRequestSent(false);
    setJoinError('');
  };

  const goInitial = () => {
    setSubView('initial');
    setShowCreateSuccess(false);
    setCreatedGroupName('');
    setCreateError('');
    resetJoinFlow();
  };

  const handleCreateGroup = () => {
    if (!groupName.trim()) {
      setCreateError('Preencha um nome para criar o grupo.');
      return;
    }

    setCreateError('');
    setCreatedGroupName(groupName.trim());
    setShowCreateSuccess(true);
    setGroupName('');
    setPrivacy('public');
    setNeedsApproval('yes');
    setBoostAsBusiness('no');
  };

  const handleSearchGroups = () => {
    if (!searchQuery.trim()) {
      setSearchError('Informe algo para pesquisar.');
      return;
    }
    setSearchError('');
    setShowJoinResult(true);
    setShowJoinStatus(false);
  };

  const handleJoinSearch = () => {
    if (!groupKey.trim()) {
      setJoinError('Informe um código de convite válido.');
      return;
    }
    setJoinError('');
    setShowJoinResult(true);
    setShowJoinStatus(false);
  };

  const handleRequestPermission = () => {
    setShowJoinStatus(true);
    setShowJoinResult(true);
    setJoinRequestSent(true);
  };

  const handleBusiness = () => {
    Alert.alert('Nutria Business', 'Fluxo Nutria Business será conectado em breve.');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.bgBlobTop} />
      <View style={styles.bgBlobBottom} />

      {subView === 'initial' && (
        <Animated.View
          style={[styles.subView, { opacity: cardOpacity, transform: [{ translateY: cardTranslateY }] }]}
        >
          <Animated.View style={styles.heroCard}>
            <View style={styles.heroBadge}>
              <Ionicons name="sparkles-outline" size={14} color={COLORS.primary} />
              <Text style={styles.heroBadgeText}>Comunidade</Text>
            </View>

            <Text style={styles.title}>Grupos Nutria</Text>
            <Text style={styles.heroSubtitle}>
              Desafios, metas e apoio real para manter sua rotina saudável em conjunto.
            </Text>

            <Image
              source={{ uri: GROUP_LANDING_IMAGE }}
              style={styles.landingImage}
              resizeMode="cover"
            />

            <View style={styles.quickStatsRow}>
              <View style={styles.quickStatChip}>
                <Text style={styles.quickStatTitle}>Desafios Semanais</Text>
                <Text style={styles.quickStatLabel}>Rotinas em Grupo</Text>
              </View>
              <View style={styles.quickStatChip}>
                <Text style={styles.quickStatTitle}>Apoio Colaborativo</Text>
                <Text style={styles.quickStatLabel}>Check-ins e Metas</Text>
              </View>
            </View>

          </Animated.View>

          <View style={styles.actionsWrap}>
            <Animated.View style={getStaggerStyle(0)}>
              <PressableScale
                style={[styles.buttonShell, styles.elevatedBtn]}
                onPress={() => setSubView('create')}
              >
                <View style={[styles.button, styles.primaryBtn]}>
                  <View style={styles.buttonContentLeft}>
                    <Ionicons name="add-circle-outline" size={18} color={COLORS.background} />
                    <Text style={[styles.buttonText, styles.primaryBtnText]}>Criar grupo</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.background} />
                </View>
              </PressableScale>
            </Animated.View>

            <Animated.View style={getStaggerStyle(1)}>
              <PressableScale
                style={[styles.buttonShell, styles.elevatedBtn]}
                onPress={() => {
                  setSubView('join');
                  resetJoinFlow();
                }}
              >
                <View style={[styles.button, styles.secondaryBtn]}>
                  <View style={styles.buttonContentLeft}>
                    <Ionicons name="key-outline" size={18} color={COLORS.textStrong} />
                    <Text style={[styles.buttonText, styles.secondaryBtnText]}>Entrar em grupo</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.textStrong} />
                </View>
              </PressableScale>
            </Animated.View>

            <Animated.View style={getStaggerStyle(2)}>
              <PressableScale
                style={[styles.buttonShell, styles.elevatedBtn]}
                onPress={handleBusiness}
              >
                <View style={[styles.button, styles.businessBtn]}>
                  <View style={styles.buttonContentLeft}>
                    <Ionicons name="briefcase-outline" size={18} color="#FFFFFF" />
                    <Text style={[styles.buttonText, styles.businessBtnText]}>Entrar com Nutria Business</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                </View>
              </PressableScale>
            </Animated.View>
          </View>
        </Animated.View>
      )}

      {subView === 'create' && (
        <Animated.View
          style={[styles.subView, { opacity: cardOpacity, transform: [{ translateY: cardTranslateY }] }]}
        >
          <Animated.View style={styles.formPanel}>
            <View style={styles.topBackRow}>
              <TouchableOpacity
                onPress={goInitial}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.75}
                style={styles.topBackBtn}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textStrong} />
              </TouchableOpacity>
            </View>

            {showCreateSuccess ? (
              <Animated.View style={[styles.createSuccessCard, { opacity: createSuccessAnim, transform: [{ scale: createSuccessAnim }] }]}>
                <View style={styles.statusIconWrap}>
                  <Ionicons name="checkmark" size={24} color="#FFFFFF" />
                </View>
                <Text style={styles.statusTitle}>Grupo criado com sucesso</Text>
                <Text style={styles.statusText}>
                  O grupo <Text style={styles.statusStrong}>{createdGroupName}</Text> já está pronto para receber participantes.
                </Text>
                <PressableScale
                  style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn, { marginTop: SPACING.sm }]}
                  onPress={goInitial}
                >
                  <View style={[styles.button, styles.secondaryBtn, { justifyContent: 'center' }]}>
                    <Text style={[styles.buttonText, styles.secondaryBtnText]}>Voltar para grupos</Text>
                  </View>
                </PressableScale>
              </Animated.View>
            ) : (
              <>
                <View style={styles.formHeaderRow}>
                  <View style={styles.formHeaderIconWrap}>
                    <Ionicons name="people" size={18} color={COLORS.background} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formTitle}>Criar Novo Grupo</Text>
                    <Text style={styles.formSubtitle}>Monte o espaço ideal para o seu desafio.</Text>
                  </View>
                </View>

                <View style={styles.tipCard}>
                  <Ionicons name="bulb-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.tipText}>Defina um nome claro para facilitar o convite de participantes.</Text>
                </View>

                <View style={styles.groupImageWrap}>
                  <Image source={{ uri: DEFAULT_GROUP_IMAGE }} style={styles.groupImage} resizeMode="cover" />
                  <View style={styles.groupImageBadge}>
                    <Ionicons name="camera-outline" size={14} color={COLORS.textStrong} />
                    <Text style={styles.groupImageBadgeText}>Foto do grupo</Text>
                  </View>
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.label}>Nome do grupo</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="text-outline" size={16} color={COLORS.textSubtitle} />
                    <TextInput
                      value={groupName}
                      onChangeText={(text) => {
                        setGroupName(text);
                        if (createError) setCreateError('');
                      }}
                      placeholder="Ex: Focados no Verao"
                      placeholderTextColor="#A8A8A8"
                      style={styles.input}
                    />
                  </View>
                </View>

                {createError ? (
                  <Animated.View style={[styles.createErrorCard, { opacity: createErrorAnim, transform: [{ scale: createErrorAnim }] }]}>
                    <Ionicons name="alert-circle-outline" size={16} color="#B42318" />
                    <Text style={styles.createErrorText}>{createError}</Text>
                  </Animated.View>
                ) : null}

                <SegmentedField
                  label="Visibilidade"
                  value={privacy}
                  onChange={setPrivacy}
                  options={[
                    { label: 'Público', value: 'public' },
                    { label: 'Privado', value: 'private' },
                  ]}
                />

                <SegmentedField
                  label="Necessita de aprovação de entrada"
                  value={needsApproval}
                  onChange={setNeedsApproval}
                  options={[
                    { label: 'Sim', value: 'yes' },
                    { label: 'Não', value: 'no' },
                  ]}
                />

                <SegmentedField
                  label="Desejo impulsionar como empresa"
                  value={boostAsBusiness}
                  onChange={setBoostAsBusiness}
                  options={[
                    { label: 'Sim', value: 'yes' },
                    { label: 'Não', value: 'no' },
                  ]}
                />

                <PressableScale
                  style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn]}
                  onPress={handleCreateGroup}
                >
                  <View style={[styles.button, styles.primaryBtn]}>
                    <View style={styles.buttonContentLeft}>
                      <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.background} />
                      <Text style={[styles.buttonText, styles.primaryBtnText]}>Criar Grupo</Text>
                    </View>
                  </View>
                </PressableScale>
              </>
            )}
          </Animated.View>
        </Animated.View>
      )}

      {subView === 'join' && (
        <Animated.View
          style={[styles.subView, { opacity: cardOpacity, transform: [{ translateY: cardTranslateY }] }]}
        >
          <Animated.View style={styles.formPanel}>
            <View style={styles.topBackRow}>
              <TouchableOpacity
                onPress={goInitial}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.75}
                style={styles.topBackBtn}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textStrong} />
              </TouchableOpacity>
            </View>

            {joinStep === 'search' && (
              <>
                <View style={styles.formHeaderRow}>
                  <View style={[styles.formHeaderIconWrap, { backgroundColor: '#1B8A48' }]}>
                    <Ionicons name="search-outline" size={18} color={COLORS.background} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formTitle}>Pesquisar Grupos</Text>
                    <Text style={styles.formSubtitle}>Descubra grupos públicos próximos a você.</Text>
                  </View>
                </View>

                <View style={[styles.tipCard, styles.tipCardSuccess]}>
                  <Ionicons name="bulb-outline" size={16} color="#1C6B3E" />
                  <Text style={[styles.tipText, styles.tipTextSuccess]}>
                    Encontre grupos com interesses em comum.
                  </Text>
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.label}>Nome ou categoria</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="search-outline" size={16} color={COLORS.textSubtitle} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={(text) => {
                        setSearchQuery(text);
                        if (searchError) setSearchError('');
                      }}
                      placeholder="Ex: Fitness, Nutrição, Running..."
                      placeholderTextColor="#A8A8A8"
                      style={styles.input}
                    />
                  </View>
                  {searchError ? (
                    <Animated.View style={[styles.joinErrorCard, { opacity: searchErrorAnim, transform: [{ scale: searchErrorAnim }] }]}>
                      <Ionicons name="alert-circle-outline" size={16} color="#B42318" />
                      <Text style={styles.joinErrorText}>{searchError}</Text>
                    </Animated.View>
                  ) : null}
                </View>

                <PressableScale
                  style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn]}
                  onPress={handleSearchGroups}
                >
                  <View style={[styles.button, styles.primaryBtn]}>
                    <View style={styles.buttonContentLeft}>
                      <Ionicons name="search-outline" size={18} color={COLORS.background} />
                      <Text style={[styles.buttonText, styles.primaryBtnText]}>Pesquisar</Text>
                    </View>
                  </View>
                </PressableScale>

                <View style={styles.dividerSection}>
                  <View style={styles.divider} />
                  <Text style={styles.dividerText}>ou</Text>
                  <View style={styles.divider} />
                </View>

                <PressableScale
                  style={[styles.buttonShell, styles.fullWidthBtn]}
                  onPress={() => {
                    setJoinStep('code');
                    setShowJoinResult(false);
                    setShowJoinStatus(false);
                  }}
                >
                  <View style={[styles.button, styles.secondaryBtn]}>
                    <View style={styles.buttonContentLeft}>
                      <Ionicons name="key-outline" size={18} color={COLORS.textStrong} />
                      <Text style={[styles.buttonText, styles.secondaryBtnText]}>Tenho um código de convite</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.textStrong} />
                  </View>
                </PressableScale>

                <View style={styles.joinFlowStack}>
                  {showJoinResult && (
                    <Animated.View style={[joinResultStyle, { opacity: Animated.multiply(joinResultAnim, joinResultFadeAnim) }]}>
                      <View style={styles.joinResultCard}>
                      <View style={styles.joinResultTopRow}>
                        <View style={styles.joinResultAvatar}>
                          <Ionicons name="people" size={20} color={COLORS.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.joinResultTitle}>{groupPreview.name}</Text>
                          <Text style={styles.joinResultSubtitle}>{groupPreview.description}</Text>
                        </View>
                      </View>
                      {joinRequestSent ? (
                        <View style={styles.joinRequestSentMessage}>
                          <Ionicons name="checkmark-circle" size={18} color="#38A169" />
                          <Text style={styles.joinRequestSentText}>Seu pedido já foi enviado</Text>
                        </View>
                      ) : (
                        <PressableScale
                          style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn]}
                          onPress={handleRequestPermission}
                        >
                          <View style={[styles.button, styles.primaryBtn]}>
                            <Text style={[styles.buttonText, styles.primaryBtnText]}>
                              {groupPreview.requiresApproval ? 'Pedir permissão para entrar' : 'Entrar no grupo'}
                            </Text>
                          </View>
                        </PressableScale>
                      )}
                      </View>
                    </Animated.View>
                  )}

                  {showJoinStatus && (
                    <Animated.View style={[joinStatusStyle, styles.joinStatusOverlay]}>
                      <View style={styles.joinStatusCard}>
                        <View style={styles.statusIconWrap}>
                          <Ionicons name="checkmark" size={24} color="#FFFFFF" />
                        </View>
                        <Text style={styles.statusTitle}>Solicitação enviada</Text>
                        <Text style={styles.statusText}>Agora é só aguardar a aprovação do administrador do grupo.</Text>
                        <View style={styles.joinStatusProgressTrack}>
                          <Animated.View
                            style={[
                              styles.joinStatusProgressFill,
                              {
                                width: joinStatusProgress.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: ['0%', '100%'],
                                }),
                              },
                            ]}
                          />
                        </View>
                      </View>
                    </Animated.View>
                  )}
                </View>
              </>
            )}

            {joinStep === 'code' && (
              <>
                <View style={styles.formHeaderRow}>
                  <View style={[styles.formHeaderIconWrap, { backgroundColor: '#1B8A48' }]}>
                    <Ionicons name="key-outline" size={18} color={COLORS.background} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formTitle}>Entrar com Código</Text>
                    <Text style={styles.formSubtitle}>Use seu código de convite para entrar.</Text>
                  </View>
                </View>

                <View style={[styles.tipCard, styles.tipCardSuccess]}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="#1C6B3E" />
                  <Text style={[styles.tipText, styles.tipTextSuccess]}>
                    Códigos de convite privados ajudam a manter os grupos com acesso controlado.
                  </Text>
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.label}>Código de Convite</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="key-outline" size={16} color={COLORS.textSubtitle} />
                    <TextInput
                      value={groupKey}
                      onChangeText={(text) => {
                        setGroupKey(text);
                        if (joinError) setJoinError('');
                      }}
                      autoCapitalize="characters"
                      placeholder="ABC-123"
                      placeholderTextColor="#A8A8A8"
                      style={styles.input}
                    />
                  </View>
                  {joinError ? (
                    <Animated.View style={[styles.joinErrorCard, { opacity: joinErrorAnim, transform: [{ scale: joinErrorAnim }] }]}>
                      <Ionicons name="alert-circle-outline" size={16} color="#B42318" />
                      <Text style={styles.joinErrorText}>{joinError}</Text>
                    </Animated.View>
                  ) : null}
                </View>

                <PressableScale
                  style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn]}
                  onPress={handleJoinSearch}
                >
                  <View style={[styles.button, styles.primaryBtn]}>
                    <View style={styles.buttonContentLeft}>
                      <Ionicons name="search-outline" size={18} color={COLORS.background} />
                      <Text style={[styles.buttonText, styles.primaryBtnText]}>Buscar</Text>
                    </View>
                  </View>
                </PressableScale>

                <View style={styles.joinFlowStack}>
                  {showJoinResult && (
                    <Animated.View style={[joinResultStyle, { opacity: Animated.multiply(joinResultAnim, joinResultFadeAnim) }]}>
                      <View style={styles.joinResultCard}>
                      <View style={styles.joinResultTopRow}>
                        <View style={styles.joinResultAvatar}>
                          <Ionicons name="people" size={20} color={COLORS.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.joinResultTitle}>{groupPreview.name}</Text>
                          <Text style={styles.joinResultSubtitle}>{groupPreview.description}</Text>
                        </View>
                      </View>
                      {joinRequestSent ? (
                        <View style={styles.joinRequestSentMessage}>
                          <Ionicons name="checkmark-circle" size={18} color="#38A169" />
                          <Text style={styles.joinRequestSentText}>Seu pedido já foi enviado</Text>
                        </View>
                      ) : (
                        <PressableScale
                          style={[styles.buttonShell, styles.fullWidthBtn, styles.elevatedBtn]}
                          onPress={handleRequestPermission}
                        >
                          <View style={[styles.button, styles.primaryBtn]}>
                            <Text style={[styles.buttonText, styles.primaryBtnText]}>
                              {groupPreview.requiresApproval ? 'Pedir permissão para entrar' : 'Entrar no grupo'}
                            </Text>
                          </View>
                        </PressableScale>
                      )}
                      </View>
                    </Animated.View>
                  )}

                  {showJoinStatus && (
                    <Animated.View style={[joinStatusStyle, styles.joinStatusOverlay]}>
                      <View style={styles.joinStatusCard}>
                        <View style={styles.statusIconWrap}>
                          <Ionicons name="checkmark" size={24} color="#FFFFFF" />
                        </View>
                        <Text style={styles.statusTitle}>Solicitação enviada</Text>
                        <Text style={styles.statusText}>Agora é só aguardar a aprovação do administrador do grupo.</Text>
                        <View style={styles.joinStatusProgressTrack}>
                          <Animated.View
                            style={[
                              styles.joinStatusProgressFill,
                              {
                                width: joinStatusProgress.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: ['0%', '100%'],
                                }),
                              },
                            ]}
                          />
                        </View>
                      </View>
                    </Animated.View>
                  )}
                </View>
              </>
            )}
          </Animated.View>
        </Animated.View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF9F5',
  },
  contentContainer: {
    paddingTop: SPACING.lg,
    paddingHorizontal: SPACING.md,
    paddingBottom: 96,
    position: 'relative',
  },
  bgBlobTop: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(254, 74, 1, 0.12)',
    zIndex: 0,
  },
  bgBlobBottom: {
    position: 'absolute',
    bottom: 0,
    left: -90,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(58, 28, 156, 0.08)',
    zIndex: 0,
  },
  subView: {
    width: '100%',
    alignItems: 'center',
    zIndex: 1,
  },
  topBackRow: {
    width: '100%',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  topBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: '#EFE4DB',
  },
  heroCard: {
    width: '100%',
    backgroundColor: COLORS.background,
    borderRadius: 26,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#F4E6DE',
    marginBottom: SPACING.md,
    ...Platform.select({
      ios: {
        shadowColor: '#A84A20',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.12,
        shadowRadius: 18,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF1E8',
    borderRadius: RADIUS.full,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: SPACING.sm,
  },
  heroBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.primary,
  },
  title: {
    width: '100%',
    textAlign: 'left',
    fontFamily: FONTS.bold,
    fontSize: 28,
    color: COLORS.textStrong,
    marginBottom: 6,
    letterSpacing: -0.4,
  },
  heroSubtitle: {
    fontFamily: FONTS.regular,
    color: COLORS.textSubtitle,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: SPACING.md,
  },
  landingImage: {
    width: '100%',
    height: 188,
    borderRadius: 20,
    marginBottom: SPACING.md,
    backgroundColor: '#FFE5D8',
    borderWidth: 1,
    borderColor: '#F5D1C0',
  },
  quickStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickStatChip: {
    flex: 1,
    backgroundColor: '#FFF4EF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#F5DCCE',
    paddingVertical: 10,
    alignItems: 'center',
  },
  quickStatTitle: {
    fontFamily: FONTS.bold,
    color: COLORS.primary,
    fontSize: 13,
  },
  quickStatLabel: {
    fontFamily: FONTS.medium,
    color: COLORS.textSubtitle,
    fontSize: 12,
  },
  heroFootnote: {
    marginTop: SPACING.sm,
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#8E6F5C',
    lineHeight: 18,
  },
  actionsWrap: {
    width: '100%',
    maxWidth: 430,
    gap: SPACING.sm,
  },
  button: {
    width: '100%',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  buttonShell: {
    width: '100%',
  },
  buttonContentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  elevatedBtn: {
    ...Platform.select({
      ios: {
        shadowColor: '#222',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
  },
  secondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E8E8',
  },
  businessBtn: {
    backgroundColor: COLORS.premiumPurple,
  },
  buttonText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  primaryBtnText: {
    color: COLORS.background,
  },
  secondaryBtnText: {
    color: COLORS.textSubtitle,
    fontFamily: FONTS.medium,
  },
  businessBtnText: {
    color: '#FFFFFF',
  },
  groupImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: COLORS.background,
    backgroundColor: COLORS.lightGray,
  },
  groupImageWrap: {
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  groupImageBadge: {
    marginTop: -10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: '#E8E8E8',
    borderRadius: RADIUS.full,
    paddingVertical: 4,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupImageBadgeText: {
    fontFamily: FONTS.medium,
    color: COLORS.textSubtitle,
    fontSize: 12,
  },
  formPanel: {
    width: '100%',
    borderRadius: 26,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: '#EDEDED',
    padding: SPACING.md,
    ...Platform.select({
      ios: {
        shadowColor: '#111',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.md,
  },
  formHeaderIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },
  formTitle: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    color: COLORS.textStrong,
  },
  formSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textSubtitle,
    marginTop: 2,
  },
  tipCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF6F0',
    borderWidth: 1,
    borderColor: '#F6DDCD',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  tipCardSuccess: {
    backgroundColor: '#EEF9F1',
    borderColor: '#CFEBD8',
  },
  tipText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: '#8E5D40',
  },
  tipTextSuccess: {
    color: '#256C42',
  },
  createSuccessCard: {
    width: '100%',
    backgroundColor: '#EAF8EE',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#B5E2C2',
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  createErrorCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  createErrorText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: '#B42318',
  },
  joinErrorCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  joinErrorText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: '#B42318',
  },
  statusStrong: {
    fontFamily: FONTS.bold,
    color: '#1C6B3E',
  },
  joinRequestSentMessage: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EAF8EE',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  joinRequestSentText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#1C6B3E',
  },
  fieldWrap: {
    width: '100%',
    marginBottom: SPACING.md,
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.textStrong,
    marginBottom: 8,
  },
  inputWrap: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#DCDCDC',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    fontFamily: FONTS.regular,
    fontSize: 15,
    color: COLORS.textStrong,
  },
  segmentWrap: {
    flexDirection: 'row',
    gap: SPACING.sm,
    backgroundColor: '#F8F8F8',
    borderRadius: RADIUS.md,
    padding: 5,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 0,
    backgroundColor: 'transparent',
    alignItems: 'center',
  },
  segmentButtonSelected: {
    borderWidth: 1,
    borderColor: '#F4C7B0',
    backgroundColor: '#FFF3EC',
  },
  segmentText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textSubtitle,
  },
  segmentTextSelected: {
    color: COLORS.primary,
    fontFamily: FONTS.bold,
  },
  fullWidthBtn: {
    width: '100%',
    marginBottom: SPACING.sm,
  },
  joinResultCard: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#EADCCF',
    backgroundColor: '#FFF9F3',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  joinResultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.sm,
  },
  joinResultAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFE7D7',
    borderWidth: 1,
    borderColor: '#F4C4AA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinResultTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: COLORS.textStrong,
    marginBottom: 2,
  },
  joinResultSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textSubtitle,
    marginBottom: 2,
  },
  joinFlowStack: {
    width: '100%',
    position: 'relative',
    marginBottom: SPACING.md,
  },
  joinStatusOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3,
    justifyContent: 'center',
  },
  joinStatusCard: {
    width: '100%',
    backgroundColor: '#EAF8EE',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#B5E2C2',
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  joinStatusProgressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CFEBD8',
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  joinStatusProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#38A169',
  },
  statusIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#38A169',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  statusTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: '#1C6B3E',
    marginBottom: 4,
  },
  statusText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#2E7A4D',
    textAlign: 'center',
    lineHeight: 20,
  },
  dividerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: SPACING.md,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: '#DCDCDC',
  },
  dividerText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textSubtitle,
  },
});
