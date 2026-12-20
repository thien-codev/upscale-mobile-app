import {Platform} from 'react-native';

export function normalizeBaseUrl(raw: string): string {
  const url = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/i.test(url)) {
    throw new Error(`Invalid API base URL: "${raw}"`);
  }
  return url;
}

/** Android emulators cannot reach the host through `localhost`; map it to 10.0.2.2. */
export function mapLocalhostForAndroid(url: string, os: string = Platform.OS): string {
  if (os !== 'android') {
    return url;
  }
  return url.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i, '$1' + '10.0.2.2');
}

export function assertSecureForRelease(url: string, isDev: boolean): void {
  if (!isDev && !/^https:\/\//i.test(url)) {
    throw new Error('API_BASE_URL must be https in release builds');
  }
}
