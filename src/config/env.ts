import Config from 'react-native-config';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {assertSecureForRelease, mapLocalhostForAndroid, normalizeBaseUrl} from './baseUrl';

const OVERRIDE_KEY = 'debug.apiBaseUrl';

export type AppEnv = 'development' | 'staging' | 'production';

const configured = normalizeBaseUrl(Config.API_BASE_URL ?? '');
assertSecureForRelease(configured, __DEV__);

export const env = {
  appEnv: (Config.APP_ENV ?? 'development') as AppEnv,
  defaultApiBaseUrl: mapLocalhostForAndroid(configured),
  stripePublishableKey: Config.STRIPE_PUBLISHABLE_KEY ?? '',
};

let override: string | null = null;

/** Active API base URL. A debug-only runtime override wins over build config. */
export function getApiBaseUrl(): string {
  return __DEV__ && override ? override : env.defaultApiBaseUrl;
}

export async function loadApiBaseUrlOverride(): Promise<void> {
  if (!__DEV__) {
    return;
  }
  const saved = await AsyncStorage.getItem(OVERRIDE_KEY);
  override = saved ? normalizeBaseUrl(saved) : null;
}

export async function setApiBaseUrlOverride(url: string | null): Promise<void> {
  if (!__DEV__) {
    return;
  }
  if (url === null || url.trim() === '') {
    override = null;
    await AsyncStorage.removeItem(OVERRIDE_KEY);
    return;
  }
  override = mapLocalhostForAndroid(normalizeBaseUrl(url));
  await AsyncStorage.setItem(OVERRIDE_KEY, override);
}
