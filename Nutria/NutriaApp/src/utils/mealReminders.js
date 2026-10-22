// src/utils/mealReminders.js
//
// Lembretes de refeição: notificações locais (agendadas no aparelho, sem servidor), no horário em que
// a pessoa costuma comer. O horário de cada refeição é aprendido com os posts dos últimos 60 dias
// (mediana, com ao menos 3 posts) ou ajustado à mão. Sempre no fuso do aparelho.
//
// Regras: nada de lembrete se a refeição do dia já foi postada, se a pessoa postou algo há pouco, no
// horário de silêncio ou acima do limite por dia. Os próximos 7 dias são reagendados toda vez que o
// app abre, que a pessoa posta ou que ela muda os ajustes.
//
// Os ajustes ficam no aparelho (AsyncStorage, por conta): nada vai para o servidor.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../../supabase';

export const REMINDER_MEALS = ['cafe_da_manha', 'almoco', 'lanche', 'jantar'];

const TEXTS = {
  cafe_da_manha: { title: 'Bom dia! Já tomou café da manhã? ☕', body: 'Se quiser, registre no Nutria.' },
  almoco:        { title: 'Hora do almoço? 🥗', body: 'Se quiser, registre no Nutria.' },
  lanche:        { title: 'Que tal um lanchinho? 🍎', body: 'Se quiser, registre no Nutria.' },
  jantar:        { title: 'Hora do jantar? 🍽️', body: 'Se quiser, registre no Nutria.' },
};

export const DEFAULT_SETTINGS = {
  enabled: true,
  quietStart: 22 * 60,   // minutos desde a meia-noite
  quietEnd: 7 * 60,
  maxPerDay: 3,
  // time: null = horário aprendido; número = minutos desde a meia-noite (ajustado à mão)
  meals: Object.fromEntries(REMINDER_MEALS.map(k => [k, { enabled: true, time: null }])),
};

const LEARN_DAYS = 60;
const MIN_SAMPLES = 3;
const SCHEDULE_DAYS = 7;
const RECENT_POST_MINUTES = 90;
const CHANNEL_ID = 'meal_reminders';

const storageKey = (userId) => `meal_reminders:${userId}`;

export async function loadSettings(userId) {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    const saved = raw ? JSON.parse(raw) : {};
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      meals: Object.fromEntries(REMINDER_MEALS.map(k => [k, { ...DEFAULT_SETTINGS.meals[k], ...(saved.meals?.[k] ?? {}) }])),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(userId, settings) {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(settings));
}

export const minutesOfDay = (date) => date.getHours() * 60 + date.getMinutes();

export function formatMinutes(min) {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// Horário habitual de cada refeição: mediana da hora dos posts. Refeições com poucos posts ficam de fora.
export function learnMealTimes(posts) {
  const byMeal = {};
  for (const p of posts) {
    if (!REMINDER_MEALS.includes(p.meal_type) || (p.post_type ?? 'meal') !== 'meal') continue;
    (byMeal[p.meal_type] ??= []).push(minutesOfDay(new Date(p.created_at)));
  }
  const learned = {};
  for (const [meal, list] of Object.entries(byMeal)) {
    if (list.length < MIN_SAMPLES) continue;
    list.sort((a, b) => a - b);
    const mid = Math.floor(list.length / 2);
    const median = list.length % 2 ? list[mid] : Math.round((list[mid - 1] + list[mid]) / 2);
    learned[meal] = Math.round(median / 5) * 5;   // de 5 em 5 minutos
  }
  return learned;
}

export async function fetchRecentPosts(userId) {
  const since = new Date(Date.now() - LEARN_DAYS * 86400000).toISOString();
  const { data } = await supabase.from('posts').select('created_at, meal_type, post_type')
    .eq('user_id', userId).gte('created_at', since);
  return data ?? [];
}

// Horário de silêncio pode atravessar a meia-noite (22:00 → 07:00)
export function inQuietHours(min, start, end) {
  if (start === end) return false;
  return start < end ? (min >= start && min < end) : (min >= start || min < end);
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// Lista pura dos lembretes dos próximos dias: [{ meal, date }]
export function buildSchedule({ now = new Date(), settings, learned, posts }) {
  if (!settings.enabled) return [];
  const todayMeals = new Set(
    posts.filter(p => sameDay(new Date(p.created_at), now) && REMINDER_MEALS.includes(p.meal_type)).map(p => p.meal_type),
  );
  const lastPost = posts.reduce((max, p) => Math.max(max, new Date(p.created_at).getTime()), 0);

  const out = [];
  for (let d = 0; d < SCHEDULE_DAYS; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const dayList = [];
    for (const meal of REMINDER_MEALS) {
      const cfg = settings.meals[meal];
      if (!cfg?.enabled) continue;
      const time = cfg.time ?? learned[meal];
      if (time == null) continue;
      if (inQuietHours(time, settings.quietStart, settings.quietEnd)) continue;
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(time / 60), time % 60);
      if (date.getTime() <= now.getTime() + 60000) continue;
      if (d === 0) {
        if (todayMeals.has(meal)) continue;
        if (lastPost && date.getTime() - lastPost < RECENT_POST_MINUTES * 60000) continue;
      }
      dayList.push({ meal, date });
    }
    dayList.sort((a, b) => a.date - b.date);
    out.push(...dayList.slice(0, settings.maxPerDay));
  }
  return out;
}

async function cancelScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter(n => n.content?.data?.type === 'meal_reminder')
      .map(n => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

// Reagenda tudo: cancela os lembretes antigos e cria os dos próximos dias. Nunca lança erro.
export async function rescheduleMealReminders(userId) {
  if (!userId) return;
  try {
    const settings = await loadSettings(userId);
    await cancelScheduled();
    if (!settings.enabled) return;

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Lembretes de refeição',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const posts = await fetchRecentPosts(userId);
    const items = buildSchedule({ settings, learned: learnMealTimes(posts), posts });
    for (const { meal, date } of items) {
      await Notifications.scheduleNotificationAsync({
        content: { ...TEXTS[meal], data: { type: 'meal_reminder', mealType: meal } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
      });
    }
  } catch (e) {
    console.warn('mealReminders.reschedule:', e?.message);
  }
}
