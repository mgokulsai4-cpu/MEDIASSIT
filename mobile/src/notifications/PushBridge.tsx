import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import type { NotificationResponse } from 'expo-notifications';
import { useAuth } from '../contexts/AuthContext';
import { notificationDestination } from './links';
import { registerForPushNotifications, subscribeToNotificationTaps } from './push';

let handledResponseId = '';

/**
 * Registers the device push token after login and routes notification taps
 * (including taps that launch the app from a cold start) to the right screen.
 * The native notifications module is loaded lazily by `push.ts`, so web never
 * initialises it.
 */
export function PushBridge() {
  const router = useRouter();
  const { token, loading } = useAuth();

  useEffect(() => {
    if (!loading && token) void registerForPushNotifications(token);
  }, [loading, token]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    const open = (response: NotificationResponse) => {
      const responseId = response.notification.request.identifier;
      if (responseId && responseId === handledResponseId) return;
      handledResponseId = responseId;
      const destination = notificationDestination(response.notification.request.content.data);
      if (destination) router.push(destination as never);
    };

    void subscribeToNotificationTaps(open).then((cleanup) => {
      if (cancelled) cleanup();
      else unsubscribe = cleanup;
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [router, token]);

  return null;
}
