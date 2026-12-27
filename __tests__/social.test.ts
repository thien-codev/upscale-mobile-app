import {appleAuth} from '@invertase/react-native-apple-authentication';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {api} from '../src/api/instance';
import {availableProviders, notReadyMessage, signInWithApple, signInWithGoogle, visibleProviders} from '../src/auth/social';

jest.mock('../src/api/instance', () => ({api: {googleToken: jest.fn(), appleSignIn: jest.fn()}}));
jest.mock('../src/config/env', () => ({env: {googleWebClientId: 'web-id', googleIosClientId: 'ios-id'}}));

const tokens = {access_token: 'a', expires_in: 900, refresh_token: 'r'.repeat(25)};
const ids = {googleWebClientId: 'web', googleIosClientId: 'ios'};

describe('availableProviders', () => {
  test('nothing when the server has neither configured', () => {
    expect(availableProviders({}, {os: 'android', ...ids})).toEqual([]);
    expect(availableProviders(undefined, {os: 'ios', ...ids})).toEqual([]);
  });
  test('android shows Google only, and only with the web client id', () => {
    const f = {google_sign_in: true, apple_sign_in: true};
    expect(availableProviders(f, {os: 'android', ...ids})).toEqual(['google']);
    expect(availableProviders(f, {os: 'android', googleWebClientId: '', googleIosClientId: ''})).toEqual([]);
  });
  test('ios shows Apple with Google (store rule), needs the iOS client id for Google', () => {
    const f = {google_sign_in: true, apple_sign_in: true};
    expect(availableProviders(f, {os: 'ios', ...ids})).toEqual(['google', 'apple']);
    expect(availableProviders(f, {os: 'ios', googleWebClientId: 'w', googleIosClientId: ''})).toEqual(['apple']);
  });
  test('ios hides Google when Apple is not available', () => {
    expect(availableProviders({google_sign_in: true}, {os: 'ios', ...ids})).toEqual([]);
    expect(availableProviders({google_sign_in: true, apple_sign_in: true}, {os: 'ios', ...ids, appleSupported: false})).toEqual([]);
  });
});

describe('visibleProviders', () => {
  test('sign-in and sign-up always offer Google, and Apple on iOS', () => {
    expect(visibleProviders('android')).toEqual(['google']);
    expect(visibleProviders('ios')).toEqual(['google', 'apple']);
  });
  test('a provider that is not set up gets a clear message', () => {
    expect(notReadyMessage('google')).toMatch(/Google/);
    expect(notReadyMessage('apple')).toMatch(/Apple/);
  });
});

describe('Google', () => {
  test('exchanges the id token with the backend', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({type: 'success', data: {idToken: 'gid'}});
    (api.googleToken as jest.Mock).mockResolvedValue(tokens);
    await expect(signInWithGoogle()).resolves.toEqual(tokens);
    expect(api.googleToken).toHaveBeenCalledWith('gid');
  });
  test('cancelling is not an error', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({type: 'cancelled'});
    await expect(signInWithGoogle()).resolves.toBeNull();
  });
  test('a missing id token is an error', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({type: 'success', data: {idToken: null}});
    await expect(signInWithGoogle()).rejects.toMatchObject({kind: 'client'});
  });
});

describe('Apple', () => {
  test('sends the identity token and the name (first sign-in only)', async () => {
    (appleAuth.performRequest as jest.Mock).mockResolvedValue({identityToken: 'aid', fullName: {givenName: 'Alex', familyName: 'Doe'}});
    (api.appleSignIn as jest.Mock).mockResolvedValue(tokens);
    await expect(signInWithApple()).resolves.toEqual(tokens);
    expect(api.appleSignIn).toHaveBeenCalledWith({identity_token: 'aid', first_name: 'Alex', last_name: 'Doe'});
  });
  test('cancelling is not an error; other failures are', async () => {
    (appleAuth.performRequest as jest.Mock).mockRejectedValueOnce({code: '1001'});
    await expect(signInWithApple()).resolves.toBeNull();
    (appleAuth.performRequest as jest.Mock).mockRejectedValueOnce({code: '1000'});
    await expect(signInWithApple()).rejects.toMatchObject({code: '1000'});
  });
});
