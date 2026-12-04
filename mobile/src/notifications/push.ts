import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '../api/client';

type NotificationsApi = typeof import('expo-notifications');
type NotificationResponse = import('expo-notifications').NotificationResponse;

const isNative = Platform.OS !== 'web';
let handlerConfigured = false;
let registeredToken = '';
let inFlight: Promise<void> | null = null;

async function notifications(): Promise<NotificationsApi> {
  // Lazy-loaded so the web bundle never initialises native push modules.
  return import('expo-notifications');
}

async function configureHandler(api: NotificationsApi): Promise<void> {
  if (handlerConfigured) return;
  handlerConfigured = true;
  api.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function projectId(): string {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? '';
}

/**
 * Ask for notification permission and register this device's Expo push token
 * with the backend. Safe to call repeatedly; the token is registered once per
 * session. Web has no Expo push token, so it is skipped.
 */
export async function registerForPushNotifications(authToken: string): Promise<void> {
  if (!isNative || !authToken || registeredToken === authToken) return;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const api = await notifications();
      await configureHandler(api);

      if (Platform.OS === 'android') {
        await api.setNotificationChannelAsync('default', {
          name: 'MedAssist+',
          importance: api.AndroidImportance.DEFAULT,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#14658C',
        });
      }

      const existing = await api.getPermissionsAsync();
      let status = existing.status;
      if (status !== 'granted') {
        status = (await api.requestPermissionsAsync()).status;
      }
      if (status !== 'granted') return;

      const project = projectId();
      if (!project) return;

      const pushToken = (await api.getExpoPushTokenAsync({ projectId: project })).data;
      await apiClientPost(pushToken);
      registeredToken = authToken;
    } catch {
      // Push is best-effort; the in-app inbox still works without it.
    }
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

async function apiClientPost(pushToken: string): Promise<void> {
  await api.post('/api/patients/notifications', {
    token: pushToken,
    device_type: Platform.OS,
  });
}

/** Listen for push taps, including a tap that cold-starts the app. */
export async function subscribeToNotificationTaps(
  handler: (response: NotificationResponse) => void,
): Promise<() => void> {
  if (!isNative) return () => undefined;
  const api = await notifications();
  await configureHandler(api);
  const subscription = api.addNotificationResponseReceivedListener(handler);
  const last = await api.getLastNotificationResponseAsync();
  if (last) {
    handler(last);
    // Avoid replaying the same stale tap on the next cold start.
    await api.clearLastNotificationResponseAsync();
  }
  return () => subscription.remove();
}
