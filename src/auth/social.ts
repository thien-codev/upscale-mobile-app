import {Platform} from 'react-native';
import {appleAuth} from '@invertase/react-native-apple-authentication';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {ApiError, type TokenResponse} from '@/api';
import {api} from '@/api/instance';
import {env} from '@/config/env';

export type SocialProvider = 'google' | 'apple';

/**
 * Which social buttons to show. A provider needs the backend to have it configured (`/app/config`
 * features) and the app to have what the SDK needs (Google client IDs, Apple only on iOS).
 * Apple requires "Sign in with Apple" whenever another social sign-in is offered, so they appear together on iOS.
 */
export function availableProviders(
  features: Record<string, boolean> | undefined,
  opts: {os: string; googleWebClientId: string; googleIosClientId: string; appleSupported?: boolean},
): SocialProvider[] {
  const ios = opts.os === 'ios';
  const apple = ios && !!features?.apple_sign_in && opts.appleSupported !== false;
  const google = !!features?.google_sign_in && !!opts.googleWebClientId && (!ios || !!opts.googleIosClientId) && (!ios || apple);
  return [...(google ? (['google'] as const) : []), ...(apple ? (['apple'] as const) : [])];
}

/** Buttons always shown, so sign-in and sign-up offer the same choices: Google everywhere, Apple on iOS. */
export const visibleProviders = (os: string): SocialProvider[] => (os === 'ios' ? ['google', 'apple'] : ['google']);

/** What to tell a person who taps a provider that is not set up yet (server flag or app client IDs missing). */
export const notReadyMessage = (p: SocialProvider) =>
  p === 'google' ? 'Google sign-in is not available yet. Use your email for now.' : 'Sign in with Apple is not available yet. Use your email for now.';

export const currentProviders = (features: Record<string, boolean> | undefined) =>
  availableProviders(features, {
    os: Platform.OS,
    googleWebClientId: env.googleWebClientId,
    googleIosClientId: env.googleIosClientId,
    appleSupported: Platform.OS === 'ios' ? appleAuth.isSupported : undefined,
  });

/** Returns tokens, or null when the person cancelled (not an error). */
export async function signInWithGoogle(): Promise<TokenResponse | null> {
  GoogleSignin.configure({webClientId: env.googleWebClientId, iosClientId: env.googleIosClientId || undefined});
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
  }
  const res = await GoogleSignin.signIn();
  if (res.type !== 'success') {
    return null;
  }
  const idToken = res.data.idToken;
  if (!idToken) {
    throw new ApiError('client', 'Google did not return a sign-in token. Try again.');
  }
  return api.googleToken(idToken);
}

export async function signInWithApple(): Promise<TokenResponse | null> {
  try {
    const r = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.EMAIL, appleAuth.Scope.FULL_NAME],
    });
    if (!r.identityToken) {
      throw new ApiError('client', 'Apple did not return a sign-in token. Try again.');
    }
    return api.appleSignIn({
      identity_token: r.identityToken,
      first_name: r.fullName?.givenName ?? null,
      last_name: r.fullName?.familyName ?? null,
    });
  } catch (e) {
    if ((e as {code?: string})?.code === appleAuth.Error.CANCELED) {
      return null;
    }
    throw e;
  }
}

export const signInWith = (p: SocialProvider) => (p === 'google' ? signInWithGoogle() : signInWithApple());
