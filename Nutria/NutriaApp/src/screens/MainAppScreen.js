// src/screens/MainAppScreen.js
//
// ⚠️  REGRA PERMANENTE — nenhum componente declarado dentro desta função.

import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import FeedTab              from './tabs/FeedTab';
import SuggestionsTab       from './tabs/SuggestionsTab';
import GroupsTab            from './tabs/GroupsTab';
import ProfileTab           from './tabs/ProfileTab';
import PublicProfileScreen  from './profile/PublicProfileScreen';
import PostDetailScreen     from './profile/PostDetailScreen';
import FollowListScreen     from './profile/FollowListScreen';
import SearchScreen         from './SearchScreen';
import { COLORS }           from '../theme';

const Stack = createNativeStackNavigator();

const TABS = [
  { key: 'feed',        icon: 'home-outline',   iconActive: 'home'   },
  { key: 'suggestions', icon: 'bulb-outline',    iconActive: 'bulb'   },
  { key: 'add',         icon: 'add',             iconActive: 'add'    }, // botão central
  { key: 'groups',      icon: 'people-outline',  iconActive: 'people' },
  { key: 'profile',     icon: 'person-outline',  iconActive: 'person' },
];

function TabItem({ tab, isActive, onPress }) {
  const isAdd = tab.key === 'add';
  return (
    <TouchableOpacity
      style={[navStyles.tabItem, isAdd && navStyles.tabItemAdd]}
      onPress={onPress}
      activeOpacity={0.7}
      hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
    >
      {isAdd ? (
        <View style={navStyles.addBtn}>
          <Ionicons name="add" size={30} color={COLORS.background} />
        </View>
      ) : (
        <Ionicons
          name={isActive ? tab.iconActive : tab.icon}
          size={28}
          color={isActive ? COLORS.primary : '#CCCCCC'}
        />
      )}
    </TouchableOpacity>
  );
}

// ── TabsRoot ──────────────────────────────────────────────────────────────────
// Usa useNavigation() AQUI — TabsRoot É uma tela registrada no Stack,
// então tem acesso garantido ao navigator correto em todos os renders.
// Passa navigation como prop para as abas, que não precisam de useNavigation().
function TabsRoot({ route }) {
  const navigation = useNavigation();
  const [activeTab, setActiveTab] = useState('feed');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (route.params?.switchTab) {
      setActiveTab(route.params.switchTab);
    }
  }, [route.params?.switchTab]);

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'feed':        return <FeedTab        navigation={navigation} openAddModal={addModalVisible} onAddModalClose={() => setAddModalVisible(false)} />;
      case 'suggestions': return <SuggestionsTab />;
      case 'groups':      return <GroupsTab />;
      case 'profile':     return <ProfileTab     navigation={navigation} />;
      default:            return <FeedTab        navigation={navigation} />;
    }
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <View style={styles.container}>
        <View style={styles.content}>
          {renderActiveTab()}
        </View>
        <View style={[navStyles.bottomNav, { paddingBottom: insets.bottom, height: 54 + insets.bottom }]}>
          {TABS.map(tab => (
            <TabItem
              key={tab.key}
              tab={tab}
              isActive={activeTab === tab.key}
              onPress={() => tab.key === 'add' ? setAddModalVisible(true) : setActiveTab(tab.key)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

export default function MainAppScreen() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="TabsRoot"      component={TabsRoot} />
      <Stack.Screen name="PublicProfile" component={PublicProfileScreen} />
      <Stack.Screen name="PostDetail"    component={PostDetailScreen} />
      <Stack.Screen name="FollowList"    component={FollowListScreen} />
      <Stack.Screen name="Search"        component={SearchScreen} options={{ animation: 'fade' }} />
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
  tabItemAdd: {
    flex: 1.2,
  },
  addBtn: {
    width: 48, height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 5,
  },
});
