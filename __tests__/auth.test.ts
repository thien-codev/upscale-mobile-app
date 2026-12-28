import * as Keychain from 'react-native-keychain';
import {clearToken, loadToken, saveToken} from '../src/auth/tokenStorage';
import {utf8Bytes, validateEmail, validatePassword, validateUsername} from '../src/auth/validation';

test('password rules match the API', () => {
  expect(validatePassword('Short1')).toBeDefined();
  expect(validatePassword('alllowercase1')).toMatch(/uppercase/);
  expect(validatePassword('NoDigitsHere')).toMatch(/digit/);
  expect(validatePassword('x'.repeat(73) + 'A1')).toMatch(/72/);
  expect(validatePassword('Valid1234')).toBeUndefined();
});

test('password length counts UTF-8 bytes like the backend', () => {
  expect(utf8Bytes('aé€😀')).toBe(1 + 2 + 3 + 4);
  const ascii72 = 'A1' + 'x'.repeat(70); // exactly 72 bytes
  expect(validatePassword(ascii72)).toBeUndefined();
  expect(validatePassword(ascii72 + 'x')).toMatch(/72 bytes/);
  const wide = 'A1' + 'é'.repeat(36); // 38 characters but 74 bytes
  expect(wide.length).toBeLessThan(72);
  expect(validatePassword(wide)).toMatch(/72 bytes/);
  expect(validatePassword('A1' + 'é'.repeat(35))).toBeUndefined(); // 72 bytes
});

test('email and username rules', () => {
  expect(validateEmail('nope')).toBeDefined();
  expect(validateEmail(' a@b.co ')).toBeUndefined();
  expect(validateUsername('')).toBe('Choose a username'); // required by the backend
  expect(validateUsername('   ')).toBe('Choose a username');
  expect(validateUsername('ab')).toBeDefined();
  expect(validateUsername('x'.repeat(51))).toBeDefined();
  expect(validateUsername('has space')).toMatch(/letters/);
  expect(validateUsername('abc')).toBeUndefined();
  expect(validateUsername('a.b_c-9')).toBeUndefined();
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
