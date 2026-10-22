// src/hooks/usePushNotifications.js
//
// Registra o device para push notifications (Expo Push Service), salva o
// token no perfil do usuário e trata o toque em notificações recebidas,
// navegando para a tela relevante.
//
// ⚠️ Push remoto não funciona no Expo Go a partir do SDK 53 — é preciso um
// development build (`eas build --profile development`) para testar de ponta
// a ponta. Notificações locais continuam funcionando no Expo Go.

import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { supabase } from '../../supabase';
import { navigateFromNotification } from '../navigation/navigationRef';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // Lembrete de refeição com o app aberto não faz sentido: a pessoa já está aqui
    const quiet = notification.request.content.data?.type === 'meal_reminder';
    return {
      shouldShowAlert: !quiet,
      shouldShowBanner: !quiet,
      shouldShowList: !quiet,
      shouldPlaySound: !quiet,
      shouldSetBadge: false,
    };
  },
});

async function registerForPushToken() {
  if (!Device.isDevice) {
    console.warn('usePushNotifications: emuladores/simuladores sem Google Play Services podem não receber push.');
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Padrão',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return null;

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    return token ?? null;
  } catch (err) {
    // Esperado no Expo Go (Android, SDK 53+) — push remoto exige development build.
    console.warn('usePushNotifications: não foi possível obter o push token (precisa de development build):', err.message);
    return null;
  }
}

// ── Navega para a tela relevante a partir do payload da notificação ────────
async function handleNotificationTap(data) {
  if (!data?.type) return;

  // A notificação também está na tela de notificações — tocar no push a marca como lida
  if (data.notificationId) {
    supabase.from('notifications').update({ read: true }).eq('id', data.notificationId)
      .then(({ error }) => {
        if (error) console.warn('usePushNotifications: falha ao marcar como lida:', error.message);
      });
  }

  switch (data.type) {
    case 'post':
      // commentId (comentário, resposta, menção e curtida em comentário): abre os
      // comentários do post e rola até ele
      navigateFromNotification('MainApp', {
        screen: 'PostDetail',
        params: { postId: data.postId, commentId: data.commentId },
      });
      break;
    case 'profile':
      navigateFromNotification('MainApp', { screen: 'PublicProfile', params: { userId: data.userId } });
      break;
    case 'group_message': {
      const { data: group } = await supabase
        .from('groups')
        .select('id, name, image_url')
        .eq('id', data.groupId)
        .maybeSingle();
      navigateFromNotification('MainApp', { screen: 'GroupChat', params: { group: group ?? { id: data.groupId } } });
      break;
    }
    case 'goals':
      navigateFromNotification('MainApp', { screen: 'Goals' });
      break;
    case 'streak_milestone':
      navigateFromNotification('MainApp', {
        screen: 'TabsRoot',
        params: { switchTab: 'profile', switchNonce: Date.now(), profileSection: 'progress', profileNonce: Date.now() },
      });
      break;
    case 'meal_reminder':
      navigateFromNotification('MainApp', { screen: 'AddMeal', params: { mealType: data.mealType } });
      break;
    case 'streak':
    default:
      navigateFromNotification('MainApp', { screen: 'TabsRoot' });
      break;
  }
}

export function usePushNotifications(userId) {
  const responseListener = useRef(null);

  // ── Registro do token — só roda quando há um userId válido (pós-onboarding) ─
  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    (async () => {
      try {
        const token = await registerForPushToken();
        if (!token || cancelled) return;
        await supabase.from('profiles').update({ push_token: token }).eq('id', userId);
      } catch (err) {
        console.warn('usePushNotifications: falha ao registrar push token:', err.message);
      }
    })();

    return () => { cancelled = true; };
  }, [userId]);

  // ── Toque em notificação (app em background/fechado ou em foreground) ─────
  useEffect(() => {
    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationTap(response.notification.request.content.data);
    });

    // Cobre o caso do app ter sido aberto a partir de uma notificação (cold start)
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response?.notification) {
        handleNotificationTap(response.notification.request.content.data);
      }
    });

    return () => {
      responseListener.current?.remove();
    };
  }, []);
}
