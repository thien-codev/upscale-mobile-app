import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {ApiError, createApiClient, createEndpoints, parseRetryAfter} from '../src/api';
import {userMessage} from '../src/i18n/errors';
import {setRefreshHandler, setToken} from '../src/auth/tokenState';
import {downloadResult, getCachedResult, purgeDownloads} from '../src/features/download';
import {formatEstimate, pollIntervalMs, progressView} from '../src/features/jobStatus';
import {chooseFilesToDelete} from '../src/features/storage';
import {throttleProgress} from '../src/features/useUpload';
import {addGuestJob, listGuestJobs} from '../src/state/guestJobs';
import {forgetJobToken, jobHeaders, rememberJobToken} from '../src/state/jobTokens';
import {loadPendingUpload, savePendingUpload} from '../src/upload/pending';
import {resumableUpload, type HttpResponse, type Transport} from '../src/upload/resumable';
import {chunkTimeoutMs, createDeviceTransport} from '../src/upload/transport';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  ({status, ok: status < 300, headers: {get: (k: string) => headers[k.toLowerCase()] ?? null}, text: async () => JSON.stringify(body)}) as unknown as Response;

beforeEach(() => {
  jest.clearAllMocks();
  forgetJobToken();
  setToken(null);
  setRefreshHandler(null);
});

// ---- guest job token ----
describe('guest job token', () => {
  const calls: {url: string; headers: Record<string, string>}[] = [];
  const api = createEndpoints(
    createApiClient({
      getBaseUrl: () => 'http://x',
      getToken: () => null,
      fetchImpl: (async (url: string, init: {headers: Record<string, string>}) => {
        calls.push({url, headers: init.headers});
        return json(200, {download_url: 'https://cdn/d', preview_url: 'https://cdn/p', thumbnail_url: 'https://cdn/t', id: 'j1'});
      }) as unknown as typeof fetch,
    }),
  );
  beforeEach(() => (calls.length = 0));

  test('status, links and cancel send X-Job-Token for a guest job', async () => {
    rememberJobToken('j1', 'gt');
    await api.getJob('j1');
    await api.links('j1');
    await api.cancelJob('j1');
    expect(calls.map(c => c.headers['X-Job-Token'])).toEqual(['gt', 'gt', 'gt']);
  });

  test('no token header for a signed-in job', async () => {
    await api.getJob('other');
    expect(calls[0].headers['X-Job-Token']).toBeUndefined();
    expect(jobHeaders('other')).toBeUndefined();
  });

  test('the token is stored with the guest job and restored on the next launch', async () => {
    await addGuestJob({id: 'j9', name: 'a.png', createdAt: '2026-01-01', token: 'secret'});
    forgetJobToken(); // app restart: memory is empty
    expect(jobHeaders('j9')).toBeUndefined();
    await listGuestJobs();
    expect(jobHeaders('j9')).toEqual({'X-Job-Token': 'secret'});
  });
});

// ---- downloads ----
describe('downloads', () => {
  const fs = ReactNativeBlobUtil.fs as unknown as Record<string, jest.Mock>;
  const fetchCalls: {url: string; headers: Record<string, string>}[] = [];
  beforeEach(async () => {
    await purgeDownloads();
    fetchCalls.length = 0;
    fs.exists.mockResolvedValue(false);
    fs.df.mockResolvedValue({free: 10 * 1024 ** 3});
    (ReactNativeBlobUtil.config as jest.Mock).mockImplementation(() => ({
      fetch: (_m: string, url: string, headers: Record<string, string>) => {
        fetchCalls.push({url, headers});
        const task = Promise.resolve({info: () => ({status: 200})}) as Promise<unknown> & {progress: jest.Mock; cancel: jest.Mock};
        task.progress = jest.fn();
        task.cancel = jest.fn();
        return task;
      },
    }));
  });

  test('a cached file is reused: no second download', async () => {
    fs.exists.mockResolvedValue(true);
    const hit = await getCachedResult('job1', 'png');
    expect(hit?.path).toBe('/cache/results/job1.png');
    const again = await downloadResult('job1', {extension: 'png'});
    expect(again.path).toBe('/cache/results/job1.png');
    expect(fetchCalls).toHaveLength(0);
  });

  test('refuses to start when there is not enough free space', async () => {
    fs.df.mockResolvedValue({free: 10 * 1024 * 1024});
    await expect(downloadResult('job2', {extension: 'mp4', expectedBytes: 300 * 1024 * 1024})).rejects.toMatchObject({code: 'no_space'});
    expect(fetchCalls).toHaveLength(0);
  });

  test('is written to a temporary name, then renamed', async () => {
    setToken('tok');
    // The signed link comes from the real api instance, which has no network here: the fallback endpoint is used.
    const r = await downloadResult('job3', {extension: 'png'});
    expect(fs.mv).toHaveBeenCalledWith('/cache/results/job3.png.part', '/cache/results/job3.png');
    expect(r.mimeType).toBe('image/png');
    expect(fetchCalls[0].headers.Authorization).toBe('Bearer tok');
  });

  test('a guest falls back to X-Job-Token on the download endpoint', async () => {
    rememberJobToken('job4', 'gt');
    await downloadResult('job4', {extension: 'mp4'});
    expect(fetchCalls[0].headers['X-Job-Token']).toBe('gt');
    expect(fetchCalls[0].url).toContain('/jobs/job4/download');
  });
});

// ---- processing screen copy ----
describe('slow job copy', () => {
  test('polling backs off for long jobs', () => {
    expect([0, 31_000, 121_000, 601_000].map(pollIntervalMs)).toEqual([2000, 5000, 10_000, 30_000]);
  });
  test('0% reads as preparing, not as a stuck bar', () => {
    const v = progressView({phase: 'processing', percent: 0, secondsSinceChange: 5});
    expect(v.headline).toBe('Preparing your file');
    expect(v.percent).toBeUndefined();
  });
  test('an unchanged percent is explained', () => {
    expect(progressView({phase: 'processing', percent: 42, secondsSinceChange: 200}).detail).toMatch(/Still working/);
    expect(progressView({phase: 'processing', percent: 42, secondsSinceChange: 10}).detail).toBeUndefined();
  });
  test('the estimate is rounded and never a countdown', () => {
    expect([20, 100, 330, 3000, 5400, 9000].map(formatEstimate)).toEqual([
      'less than a minute', 'about 2 min', 'about 6 min', 'about 50 min', 'about 1 h 30 min', 'about 2 h 30 min',
    ]);
    expect(progressView({phase: 'processing', percent: 10, estimateSeconds: 3000, secondsSinceChange: 0}).headline).toBe('Enhancing · 10% · about 50 min left');
  });
});

// ---- cache pruning ----
test('pruning removes old files, then the oldest until the cache fits', () => {
  const now = 1_000_000_000;
  const f = (path: string, size: number, age: number) => ({path, size, lastModified: now - age});
  const doomed = chooseFilesToDelete([f('old', 10, 9_000), f('a', 60, 3_000), f('b', 60, 2_000), f('c', 60, 1_000)], {maxBytes: 100, maxAgeMs: 5_000, now});
  expect(doomed.sort()).toEqual(['a', 'b', 'old']);
  expect(chooseFilesToDelete([f('a', 60, 3_000)], {maxBytes: 0, maxAgeMs: 5_000, now, keep: new Set(['a'])})).toEqual([]);
});

// ---- Retry-After ----
test('Retry-After is read as seconds or a date and shown to the person', () => {
  expect(parseRetryAfter('7')).toBe(7);
  expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:10 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'))).toBe(10);
  expect(parseRetryAfter('nope')).toBeUndefined();
  expect(userMessage(new ApiError('client', 'x', {status: 429, retryAfterSeconds: 12}))).toBe('Too many requests. Try again in 12 s.');
});

// ---- upload robustness ----
describe('upload', () => {
  const r = (status: number, body: unknown = null, headers: Record<string, string> = {}): HttpResponse => ({status, body, headers});
  const media = {uri: 'file:///x.mp4', name: 'x.mp4', mimeType: 'video/mp4', kind: 'video' as const, sizeBytes: 100};
  const settings = {scale: 2, denoise: 0, sharpening: 0, faceEnhance: false, outputFormat: 'png'} as never;
  const job = {id: 'job1', status: 'pending'};
  const sleeps: number[] = [];
  const sleep = async (ms: number) => {
    sleeps.push(ms);
  };
  beforeEach(() => (sleeps.length = 0));

  test('a saved session continues from the server offset without declaring the file again', async () => {
    const calls: string[] = [];
    const t: Transport = {
      async json(method, path) {
        calls.push(`${method} ${path}`);
        return method === 'HEAD' ? r(200, null, {'upload-offset': '60'}) : r(200, job);
      },
      async chunk(_p, {start, end}) {
        calls.push(`PATCH ${start}-${end}`);
        return r(204, null, {'upload-offset': String(end)});
      },
    };
    const sessions: unknown[] = [];
    await resumableUpload({transport: t, media, settings, sleep, resume: {uploadId: 'u1', size: 100, chunkSize: 40}, onSession: s => sessions.push(s)});
    expect(calls).toEqual(['HEAD /uploads/u1', 'PATCH 60-100', 'POST /uploads/u1/complete']);
    expect(sessions).toHaveLength(1);
  });

  test('if the server forgot the upload, a new one is started', async () => {
    const calls: string[] = [];
    const t: Transport = {
      async json(method, path) {
        calls.push(`${method} ${path}`);
        if (method === 'HEAD') {
          return r(404, {error: {code: 'not_found', message: 'gone'}});
        }
        return method === 'POST' && path === '/uploads' ? r(201, {upload_id: 'u2', size: 100, offset: 0, chunk_size: 100}) : r(200, job);
      },
      async chunk(_p, {end}) {
        return r(204, null, {'upload-offset': String(end)});
      },
    };
    await resumableUpload({transport: t, media, settings, sleep, resume: {uploadId: 'old', size: 100, chunkSize: 40}});
    expect(calls).toEqual(['HEAD /uploads/old', 'POST /uploads', 'POST /uploads/u2/complete']);
  });

  test('a 429 waits for Retry-After before the chunk is sent again', async () => {
    let n = 0;
    const t: Transport = {
      async json(method, path) {
        if (method === 'POST' && path === '/uploads') {
          return r(201, {upload_id: 'u1', size: 100, offset: 0, chunk_size: 100});
        }
        return method === 'HEAD' ? r(200, null, {'upload-offset': '0'}) : r(200, job);
      },
      async chunk(_p, {end}) {
        return ++n === 1 ? r(429, {error: {code: 'rate_limited', message: 'slow'}}, {'retry-after': '9'}) : r(204, null, {'upload-offset': String(end)});
      },
    };
    await resumableUpload({transport: t, media, settings, sleep});
    expect(sleeps).toEqual([9000]);
  });

  test('chunk timeouts grow for big chunks on slow links', () => {
    expect(chunkTimeoutMs(1024 * 1024)).toBe(120_000);
    expect(chunkTimeoutMs(8 * 1024 * 1024)).toBe(342_000);
    expect(chunkTimeoutMs(1024 ** 3)).toBe(600_000);
  });

  test('a 401 on a chunk refreshes the token once and sends the chunk again', async () => {
    setToken('old');
    setRefreshHandler(async () => {
      setToken('new');
      return 'new';
    });
    const seen: string[] = [];
    (ReactNativeBlobUtil.config as jest.Mock).mockImplementation(() => ({
      fetch: (_m: string, _u: string, headers: Record<string, string>) => {
        seen.push(headers.Authorization);
        const status = headers.Authorization === 'Bearer old' ? 401 : 204;
        const task = Promise.resolve({info: () => ({status, headers: {}}), text: async () => ''}) as Promise<unknown> & {uploadProgress: jest.Mock; cancel: jest.Mock};
        task.uploadProgress = jest.fn();
        task.cancel = jest.fn();
        return task;
      },
    }));
    const res = await createDeviceTransport('file:///x.mp4').chunk('/uploads/u1', {start: 0, end: 10}, {}, () => undefined);
    expect(seen).toEqual(['Bearer old', 'Bearer new']);
    expect(res.status).toBe(204);
  });

  test('a saved upload survives a restart, and an old one is dropped', async () => {
    const p = {session: {uploadId: 'u1', size: 100, chunkSize: 40}, media, settings, idempotencyKey: 'k', savedAt: 1000};
    await savePendingUpload(p);
    expect((await loadPendingUpload(2000))?.session.uploadId).toBe('u1');
    expect(await loadPendingUpload(1000 + 25 * 3600_000)).toBeNull();
    expect(await AsyncStorage.getItem('upload.pending')).toBeNull();
  });

  test('progress is drawn at most about four times a second', () => {
    let t = 0;
    const out: number[] = [];
    const push = throttleProgress(f => out.push(f), () => t);
    for (let i = 0; i <= 100; i++) {
      t = i * 10; // 1% every 10 ms
      push(i / 100);
    }
    expect(out.length).toBeLessThanOrEqual(6);
    expect(out[out.length - 1]).toBe(1);
  });
});
