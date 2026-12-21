import {compareVersions, needsUpdate} from '../src/config/appConfig';

test('compares dotted versions numerically', () => {
  expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
  expect(compareVersions('1.0', '1.0.0')).toBe(0);
  expect(compareVersions('0.0.1', '0.1.0')).toBeLessThan(0);
});

test('needs an update only when older than the minimum', () => {
  expect(needsUpdate('0.0.1', '1.0.0')).toBe(true);
  expect(needsUpdate('1.0.0', '1.0.0')).toBe(false);
  expect(needsUpdate('2.0.0', '1.5.0')).toBe(false);
});
