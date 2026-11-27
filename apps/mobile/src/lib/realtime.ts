import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import type { AppNotification } from '../api/types';
import { getApi } from './apiInstance';

let handlerInstalled = false;

async function showLocal(n: AppNotification) {
  if (Platform.OS === 'web') return;
  try {
    if (!handlerInstalled) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', { name: 'LOKTA', importance: Notifications.AndroidImportance.DEFAULT });
      }
      handlerInstalled = true;
    }
    const permission = await Notifications.getPermissionsAsync();
    const granted = permission.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;
    await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body ?? undefined }, trigger: null });
  } catch {
    // a missing local banner must never break the app; the in-app list still updates
  }
}

/** Admins: any station, compartment, anomaly or order change refreshes the admin screens. */
export function useAdminRealtime(enabled: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    return getApi().subscribeAdmin(() => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    });
  }, [enabled, queryClient]);
}

/** Keeps order and notification queries fresh from Supabase Realtime for the signed-in user. */
export function useUserRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const api = getApi();
    let off: (() => void) | null = null;
    let alive = true;
    api.currentUserId().then((userId) => {
      if (!alive || !userId) return;
      off = api.subscribeUser(userId, {
        onOrderChange: (orderId) => {
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
          void queryClient.invalidateQueries({ queryKey: ['order', orderId] });
          void queryClient.invalidateQueries({ queryKey: ['orderEvents', orderId] });
          void queryClient.invalidateQueries({ queryKey: ['tracking', orderId] });
          void queryClient.invalidateQueries({ queryKey: ['access', orderId] });
          void queryClient.invalidateQueries({ queryKey: ['balance'] });
          void queryClient.invalidateQueries({ queryKey: ['courierTasks'] });
          void queryClient.invalidateQueries({ queryKey: ['courierHistory'] });
        },
        onNotification: (n) => {
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          // admins: a critical anomaly changes the overview and station views
          if (n.type === 'anomaly') void queryClient.invalidateQueries({ queryKey: ['admin'] });
          void showLocal(n);
        },
      });
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [queryClient]);
}
