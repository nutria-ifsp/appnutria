// src/screens/MainAppScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro desta função.
//
// O bottom sheet de novo post é gerenciado AQUI no TabsRoot —
// não no FeedTab. Isso evita toda a cadeia de props e garante
// que o botão + funcione independente de qual aba está ativa.

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Platform,
  Modal, Image, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Alert, Animated,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import FeedTab             from './tabs/FeedTab';
import SuggestionsTab      from './tabs/SuggestionsTab';
import GroupsTab           from './tabs/GroupsTab';
import ProfileTab          from './tabs/ProfileTab';
import PublicProfileScreen from './profile/PublicProfileScreen';
import PostDetailScreen    from './profile/PostDetailScreen';
import FollowListScreen    from './profile/FollowListScreen';
import SearchScreen        from './SearchScreen';
import AddMealScreen       from './AddMealScreen';
import EditProfileScreen   from './EditProfileScreen';
import GoalScreen          from './GoalScreen';
import CaloricDataScreen   from './CaloricDataScreen';
import GroupDetailScreen    from './GroupDetailScreen';
import GroupChatScreen      from './GroupChatScreen';
import { useUser }         from '../context/UserContext';
import { processStreak }   from '../hooks/useStreak';
import { supabase }        from '../../supabase';
import { COLORS, FONTS, SPACING, RADIUS } from '../theme';

const Stack = createNativeStackNavigator();
const DEFAULT_AVATAR = require('../../assets/images/avatar-default.png');

// ── Configuração das abas ─────────────────────────────────────────────────────
const TABS = [
  { key: 'feed',        icon: 'home-outline',  iconActive: 'home'   },
  { key: 'suggestions', icon: 'bulb-outline',  iconActive: 'bulb'   },
  { key: 'add',         icon: 'add-circle-outline', iconActive: 'add-circle-outline' },
  { key: 'groups',      icon: 'people-outline',iconActive: 'people' },
  { key: 'profile',     icon: 'person-outline',iconActive: 'person' },
];

// ── TabItem ───────────────────────────────────────────────────────────────────
function TabItem({ tab, isActive, onPress }) {
  const isAdd = tab.key === 'add';
  return (
    <TouchableOpacity
      style={navStyles.tabItem}
      onPress={onPress}
      activeOpacity={0.6}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons
        name={tab.icon}
        size={isAdd ? 32 : 26}
        color={isAdd ? COLORS.primary : isActive ? COLORS.primary : '#CCCCCC'}
      />
    </TouchableOpacity>
  );
}

// ── NewPostSheet ──────────────────────────────────────────────────────────────
// Bottom sheet de criação de post — gerenciado pelo TabsRoot.
// UX: tudo acessível no terço inferior da tela sem reposicionar a mão.
// Fluxo: toca na área de foto → escolhe câmera ou galeria (ActionSheet nativo
// via Alert) → preview aparece inline → digita legenda → publica.
function NewPostSheet({ visible, onClose, onPublished }) {
  const { session, profile, updateProfile } = useUser();
  const userId = session?.user?.id;

  const [pickedImage, setPickedImage] = useState(null);
  const [caption,     setCaption]     = useState('');
  const [publishing,  setPublishing]  = useState(false);

  // Limpa estado ao fechar
  const handleClose = () => {
    setPickedImage(null);
    setCaption('');
    onClose();
  };

  // Abre Action Sheet nativo para escolher fonte
  const handlePickPhoto = () => {
    Alert.alert(
      'Nova Refeição',
      'Como você quer adicionar a foto?',
      [
        { text: 'Câmera', onPress: openCamera },
        { text: 'Galeria', onPress: openGallery },
        { text: 'Cancelar', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const openCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos da câmera.'); return; }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.8 });
    if (!result.canceled) setPickedImage(result.assets[0].uri);
  };

  const openGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Precisamos da galeria.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.8 });
    if (!result.canceled) setPickedImage(result.assets[0].uri);
  };

  const handlePublish = async () => {
    if (!pickedImage || publishing) return;
    setPublishing(true);
    try {
      const response = await fetch(pickedImage);
      const blob     = await response.blob();
      const arrayBuf = await new Response(blob).arrayBuffer();
      const filePath = `${userId}/${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('posts').upload(filePath, arrayBuf, { contentType: 'image/jpeg', upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);

      const { data: newPost, error: insertErr } = await supabase
        .from('posts')
        .insert({ user_id: userId, image_url: urlData.publicUrl, caption: caption.trim() || null, likes_count: 0 })
        .select(`id, image_url, caption, likes_count, created_at, profiles ( id, username, avatar_url, streak )`)
        .single();
      if (insertErr) throw insertErr;

      const newStreak = await processStreak(userId, profile?.streak ?? 0);
      await updateProfile({ streak: newStreak });

      onPublished(newPost);
      handleClose();
    } catch (err) {
      Alert.alert('Erro ao publicar', err.message ?? 'Tente novamente.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      {/* Backdrop — toque fora fecha */}
      <TouchableOpacity style={sheet.backdrop} activeOpacity={1} onPress={handleClose} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={sheet.kavWrapper}
      >
        <View style={sheet.container}>
          {/* Alça visual */}
          <View style={sheet.handle} />

          {/* Header */}
          <View style={sheet.header}>
            <TouchableOpacity onPress={handleClose}>
              <Text style={sheet.cancelBtn}>Cancelar</Text>
            </TouchableOpacity>
            <Text style={sheet.title}>Nova Refeição</Text>
            <TouchableOpacity
              onPress={handlePublish}
              disabled={!pickedImage || publishing}
            >
              {publishing
                ? <ActivityIndicator size="small" color={COLORS.primary} />
                : <Text style={[sheet.publishBtn, !pickedImage && sheet.publishBtnDisabled]}>
                    Publicar
                  </Text>
              }
            </TouchableOpacity>
          </View>

          {/* Área de foto — toque para escolher */}
          <TouchableOpacity
            style={sheet.photoArea}
            onPress={handlePickPhoto}
            activeOpacity={0.85}
          >
            {pickedImage ? (
              <>
                <Image source={{ uri: pickedImage }} style={sheet.photoPreview} resizeMode="cover" />
                <View style={sheet.photoEditBadge}>
                  <Ionicons name="pencil" size={14} color="#FFF" />
                </View>
              </>
            ) : (
              <View style={sheet.photoPlaceholder}>
                <Ionicons name="camera-outline" size={36} color={COLORS.textSubtitle} />
                <Text style={sheet.photoPlaceholderText}>Toque para adicionar foto</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Legenda */}
          <View style={sheet.captionRow}>
            <Image
              source={profile?.avatar_url ? { uri: profile.avatar_url } : DEFAULT_AVATAR}
              style={sheet.avatar}
            />
            <TextInput
              style={sheet.captionInput}
              placeholder="Escreva uma legenda..."
              placeholderTextColor={COLORS.textSubtitle}
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={300}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const sheet = StyleSheet.create({
  backdrop:           { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  kavWrapper:         { justifyContent: 'flex-end' },
  container:          { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: Platform.OS === 'ios' ? 34 : 16 },
  handle:             { width: 40, height: 4, borderRadius: 2, backgroundColor: '#DDD', alignSelf: 'center', marginTop: 10, marginBottom: 4 },
  header:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  title:              { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.textStrong },
  cancelBtn:          { fontFamily: FONTS.regular, fontSize: 15, color: COLORS.textSubtitle },
  publishBtn:         { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.primary },
  publishBtnDisabled: { color: '#CCC' },
  photoArea:          { margin: 16, borderRadius: 14, overflow: 'hidden', height: 220, backgroundColor: COLORS.lightGray },
  photoPreview:       { width: '100%', height: '100%' },
  photoEditBadge:     { position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 16, padding: 6 },
  photoPlaceholder:   { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  photoPlaceholderText:{ fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textSubtitle },
  captionRow:         { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingBottom: 8, gap: 10 },
  avatar:             { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.lightGray },
  captionInput:       { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: COLORS.textStrong, minHeight: 44, maxHeight: 100, textAlignVertical: 'top' },
});

// ── TabsRoot ──────────────────────────────────────────────────────────────────
function TabsRoot({ route }) {
  const navigation  = useNavigation();
  const insets      = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState('feed');
  const feedRef = useRef(null);

  useEffect(() => {
    if (route.params?.switchTab) setActiveTab(route.params.switchTab);
  }, [route.params?.switchTab]);

  const handlePublished = (newPost) => {
    // Garante que o feed mostra o novo post e vai para a aba feed
    setActiveTab('feed');
    feedRef.current?.prependPost(newPost);
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'feed':        return <FeedTab navigation={navigation} feedRef={feedRef} />;
      case 'suggestions': return <SuggestionsTab />;
      case 'groups':      return <GroupsTab navigation={navigation} />;
      case 'profile':     return <ProfileTab navigation={navigation} />;
      default:            return <FeedTab navigation={navigation} feedRef={feedRef} />;
    }
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <View style={styles.container}>
        <View style={styles.content}>
          {renderActiveTab()}
        </View>

        {/* Bottom nav */}
        <View style={[navStyles.bottomNav, { paddingBottom: insets.bottom, height: 54 + insets.bottom }]}>
          {TABS.map(tab => (
            <TabItem
              key={tab.key}
              tab={tab}
              isActive={activeTab === tab.key}
              onPress={() => tab.key === 'add' ? navigation.navigate('AddMeal') : setActiveTab(tab.key)}
            />
          ))}
        </View>
      </View>

    </View>
  );
}

// ── MainAppScreen ─────────────────────────────────────────────────────────────
export default function MainAppScreen() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="TabsRoot"      component={TabsRoot} />
      <Stack.Screen name="PublicProfile" component={PublicProfileScreen} />
      <Stack.Screen name="PostDetail"    component={PostDetailScreen} />
      <Stack.Screen name="FollowList"    component={FollowListScreen} />
      <Stack.Screen name="Search"        component={SearchScreen} options={{ animation: 'fade' }} />
      <Stack.Screen name="AddMeal"        component={AddMealScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="EditProfile"    component={EditProfileScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="Goal"            component={GoalScreen} />
      <Stack.Screen name="CaloricData"     component={CaloricDataScreen} />
      <Stack.Screen name="GroupDetail"     component={GroupDetailScreen} />
      <Stack.Screen
        name="GroupChat"
        component={GroupChatScreen}
        options={{
          animation: 'slide_from_right',
          gestureEnabled: true,
          gestureDirection: 'horizontal',
          animationDuration: 200,
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  safeArea:  { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1 },
  content:   { flex: 1 },
});

const navStyles = StyleSheet.create({
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 12,
    paddingHorizontal: 20,
  },
  tabItem: {
    flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%',
  },
});
