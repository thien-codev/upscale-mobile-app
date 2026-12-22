import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {ApiError, createApiClient} from '../src/api';
import {OfflineBanner} from '../src/components/OfflineBanner';
import {downloadResult, purgeDownloads} from '../src/features/download';
import {setToken} from '../src/auth/tokenState';
import {strings, userMessage} from '../src/i18n/errors';
import {reportServerStatus, useServerStatus} from '../src/state/serverStatus';
import {colors} from '../src/theme';

// ---- contrast (WCAG 2.x) ----
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each([
  ['body text', colors.ink, colors.background],
  ['subtle text', colors.inkSubtle, colors.background],
  ['subtle text on cards', colors.inkSubtle, colors.surface],
  ['error text', colors.danger, colors.background],
  ['text on filled controls (buttons, selected segment, tags)', colors.onPrimary, colors.primaryDark],
  ['link / back text', colors.primaryDark, colors.background],
  ['banner text', colors.onPrimary, colors.ink],
])('contrast %s is at least 4.5:1', (_n, fg, bg) => {
  expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
});

// ---- error copy ----
test('userMessage maps backend codes and kinds to central copy', () => {
  expect(userMessage(new ApiError('client', 'x', {status: 402, code: 'insufficient_credits'}))).toBe(strings.insufficientCredits);
  expect(userMessage(new ApiError('client', 'x', {status: 429, code: 'rate_limited'}))).toBe(strings.rateLimited);
  expect(userMessage(new ApiError('client', 'x', {status: 413, code: 'file_too_large', details: {max_mb: 200}}))).toContain('200 MB');
  expect(userMessage(new ApiError('network', 'x'))).toBe(strings.offline);
  expect(userMessage(new ApiError('server', 'x', {status: 503}))).toBe(strings.maintenance);
  expect(userMessage(new ApiError('server', 'x', {status: 500}))).toBe(strings.server);
  expect(userMessage(new ApiError('validation', 'Email is taken'))).toBe('Email is taken');
  expect(userMessage(new Error('boom'), 'fallback')).toBe('fallback');
});

// ---- server-down state ----
test('the client reports 5xx as server down and the next good response clears it', async () => {
  const seen: [boolean, number | undefined][] = [];
  const f = jest
    .fn()
    .mockResolvedValueOnce({status: 503, ok: false, text: async () => '{}'})
    .mockResolvedValueOnce({status: 200, ok: true, text: async () => '{}'});
  const c = createApiClient({getBaseUrl: () => 'http://a', getToken: () => null, fetchImpl: f as unknown as typeof fetch, onServerStatus: (d, s) => seen.push([d, s])});
  await expect(c.request('GET', '/x')).rejects.toMatchObject({kind: 'server'});
  await c.request('GET', '/x');
  expect(seen).toEqual([[true, 503], [false, 200]]);
});

test('banner shows the maintenance message with Retry, and Retry clears it', async () => {
  reportServerStatus(true, 503);
  const qc = new QueryClient();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <QueryClientProvider client={qc}>
        <OfflineBanner />
      </QueryClientProvider>,
    );
  });
  expect(JSON.stringify(tree.toJSON())).toContain(strings.maintenance);
  const retry = tree.root.findByProps({accessibilityLabel: 'Retry'});
  await ReactTestRenderer.act(async () => retry.props.onPress());
  expect(useServerStatus.getState().down).toBe(false);
  expect(tree.toJSON()).toBeNull();
});

// ---- cached result files are purged ----
test('downloaded results are removed on purge (one job, then all)', async () => {
  setToken('tok');
  (ReactNativeBlobUtil.config as jest.Mock).mockImplementation(() => ({
    fetch: () => {
      const task = Promise.resolve({info: () => ({status: 200}), path: () => '/cache/x.png'}) as Promise<unknown> & {
        progress: jest.Mock;
        cancel: jest.Mock;
      };
      task.progress = jest.fn();
      task.cancel = jest.fn();
      return task;
    },
  }));
  const a = await downloadResult('job-a', {extension: 'png'});
  const b = await downloadResult('job-b', {extension: 'png'});
  await purgeDownloads('job-a');
  expect(ReactNativeBlobUtil.fs.unlink).toHaveBeenCalledWith(a.path);
  expect(ReactNativeBlobUtil.fs.unlink).not.toHaveBeenCalledWith(b.path);
  await purgeDownloads();
  expect(ReactNativeBlobUtil.fs.unlink).toHaveBeenCalledWith('/cache/results'); // the whole results folder
});
