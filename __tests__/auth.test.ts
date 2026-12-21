import * as Keychain from 'react-native-keychain';
import {clearToken, loadToken, saveToken} from '../src/auth/tokenStorage';
import {validateEmail, validatePassword, validateUsername} from '../src/auth/validation';

test('password rules match the API', () => {
  expect(validatePassword('Short1')).toBeDefined();
  expect(validatePassword('alllowercase1')).toMatch(/uppercase/);
  expect(validatePassword('NoDigitsHere')).toMatch(/digit/);
  expect(validatePassword('x'.repeat(256) + 'A1')).toMatch(/255/);
  expect(validatePassword('Valid1234')).toBeUndefined();
});

test('email and username rules', () => {
  expect(validateEmail('nope')).toBeDefined();
  expect(validateEmail(' a@b.co ')).toBeUndefined();
  expect(validateUsername('')).toBeUndefined();
  expect(validateUsername('ab')).toBeDefined();
  expect(validateUsername('abc')).toBeUndefined();
});

test('token storage round-trips and honours expiry', async () => {
  await saveToken('abc', 60);
  expect(await loadToken()).toBe('abc');
  expect(await loadToken(Date.now() + 61_000)).toBeNull();
  expect(await loadToken()).toBeNull(); // expired entry was cleared
  await saveToken('def', 60);
  await clearToken();
  expect(await loadToken()).toBeNull();
  expect(Keychain.resetGenericPassword).toHaveBeenCalled();
});
