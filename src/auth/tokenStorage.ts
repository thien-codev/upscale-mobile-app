import * as Keychain from 'react-native-keychain';

const SERVICE = 'upscale.auth';

type Stored = {token: string; expiresAt: number};

/** Stores the bearer token in Keychain (iOS) / Keystore-backed storage (Android). */
export async function saveToken(token: string, expiresInSeconds: number): Promise<void> {
  const value: Stored = {token, expiresAt: Date.now() + expiresInSeconds * 1000};
  await Keychain.setGenericPassword('token', JSON.stringify(value), {
    service: SERVICE,
    accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

/** Returns the stored token, or null when missing or past its expiry. */
export async function loadToken(now: number = Date.now()): Promise<string | null> {
  const creds = await Keychain.getGenericPassword({service: SERVICE});
  if (!creds) {
    return null;
  }
  try {
    const v = JSON.parse(creds.password) as Stored;
    if (!v.token || v.expiresAt <= now) {
      await clearToken();
      return null;
    }
    return v.token;
  } catch {
    await clearToken();
    return null;
  }
}

export async function clearToken(): Promise<void> {
  await Keychain.resetGenericPassword({service: SERVICE});
}
