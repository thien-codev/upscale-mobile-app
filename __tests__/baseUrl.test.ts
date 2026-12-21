import {assertSecureForRelease, mapLocalhostForAndroid, normalizeBaseUrl} from '../src/config/baseUrl';

test('normalizes trailing slashes and rejects garbage', () => {
  expect(normalizeBaseUrl(' http://localhost:8000/ ')).toBe('http://localhost:8000');
  expect(() => normalizeBaseUrl('localhost')).toThrow();
  expect(() => normalizeBaseUrl('')).toThrow();
});

test('maps localhost to 10.0.2.2 on android only', () => {
  expect(mapLocalhostForAndroid('http://localhost:8000', 'android')).toBe('http://10.0.2.2:8000');
  expect(mapLocalhostForAndroid('http://127.0.0.1:8000', 'android')).toBe('http://10.0.2.2:8000');
  expect(mapLocalhostForAndroid('http://localhost:8000', 'ios')).toBe('http://localhost:8000');
  expect(mapLocalhostForAndroid('https://api.example.com', 'android')).toBe('https://api.example.com');
});

test('release requires https', () => {
  expect(() => assertSecureForRelease('http://x.com', false)).toThrow();
  expect(() => assertSecureForRelease('https://x.com', false)).not.toThrow();
  expect(() => assertSecureForRelease('http://localhost:8000', true)).not.toThrow();
});
