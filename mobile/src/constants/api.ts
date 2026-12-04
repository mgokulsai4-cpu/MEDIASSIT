import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Resolve the backend URL for development.
 *
 * A phone running Expo Go cannot reach the laptop through `localhost` - that
 * points at the phone itself. Use the host Expo is being served from (the
 * laptop's LAN IP) so native devices and browsers opened over the LAN both
 * reach the backend. Android emulators still need 10.0.2.2.
 */
function devApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:4000`;
  }

  const manifest = Constants as unknown as {
    manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
    manifest?: { debuggerHost?: string };
  };
  const hostUri =
    Constants.expoConfig?.hostUri ??
    manifest.manifest2?.extra?.expoClient?.hostUri ??
    manifest.manifest?.debuggerHost;
  const host = hostUri?.split(':')[0];

  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:4000`;
  }
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000';
  return 'http://localhost:4000';
}

const DEV_API = devApiUrl();

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

if (!configuredApiUrl && !__DEV__) {
  console.warn(
    '[config] EXPO_PUBLIC_API_URL is not set. Production API requests will fail; set it before building.',
  );
}

export const API_BASE = configuredApiUrl || (__DEV__ ? DEV_API : 'https://api.medassist.example.com');
