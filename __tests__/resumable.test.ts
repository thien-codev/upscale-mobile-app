import {ApiError} from '../src/api';
import {resumableUpload, type HttpResponse, type Transport} from '../src/upload/resumable';

const media = {uri: 'file:///x.mp4', name: 'x.mp4', mimeType: 'video/mp4', kind: 'video' as const, sizeBytes: 100};
const settings = {scale: 2, denoise: 0, sharpening: 0, faceEnhance: false, outputFormat: 'png'} as never;
const job = {id: 'job1', status: 'pending'};
const r = (status: number, body: unknown = null, headers: Record<string, string> = {}): HttpResponse => ({status, body, headers});
const status = (extra = {}) => ({upload_id: 'u1', size: 100, offset: 0, chunk_size: 40, ...extra});
const sleep = async () => undefined;

function server(opts: {dropAt?: number[]; guest?: boolean} = {}) {
  let offset = 0;
  const drops = [...(opts.dropAt ?? [])];
  const calls: string[] = [];
  const t: Transport = {
    async json(method, path, o) {
      calls.push(`${method} ${path}${o?.headers?.['Idempotency-Key'] ? ' key' : ''}${o?.headers?.['X-Job-Token'] ? ' guest' : ''}`);
      if (method === 'POST' && path === '/uploads') {
        return r(201, status(opts.guest ? {access_token: 'gt'} : {}));
      }
      if (method === 'HEAD') {
        return r(200, null, {'upload-offset': String(offset)});
      }
      return r(200, job);
    },
    async chunk(_p, {start, end}, headers, onProgress) {
      calls.push(`PATCH ${start}-${end}`);
      if (headers['Upload-Offset'] !== String(offset)) {
        return r(409, {error: {code: 'offset_mismatch', message: 'x', details: {offset}}});
      }
      if (drops.length && drops[0] === start) {
        drops.shift();
        offset = start + 10; // 10 bytes of this chunk arrived before the connection dropped
        throw new ApiError('network', 'down');
      }
      onProgress(end - start);
      offset = end;
      return r(204, null, {'upload-offset': String(end)});
    },
  };
  return {t, calls};
}

test('sends chunks in order and completes with the idempotency key', async () => {
  const s = server();
  const progress: number[] = [];
  const out = await resumableUpload({transport: s.t, media, settings, idempotencyKey: 'k', sleep, onProgress: p => progress.push(p)});
  expect(out).toEqual(job);
  expect(s.calls).toEqual(['POST /uploads', 'PATCH 0-40', 'PATCH 40-80', 'PATCH 80-100', 'POST /uploads/u1/complete key']);
  expect(progress[progress.length - 1]).toBe(1);
});

test('after a dropped connection it asks the server offset and continues from there', async () => {
  const s = server({dropAt: [40]});
  await resumableUpload({transport: s.t, media, settings, sleep});
  expect(s.calls).toEqual([
    'POST /uploads', 'PATCH 0-40', 'PATCH 40-80', 'HEAD /uploads/u1', 'PATCH 50-90', 'PATCH 90-100', 'POST /uploads/u1/complete',
  ]);
});

test('a 409 offset_mismatch resumes at the offset the server reports', async () => {
  const s = server();
  let first = true;
  const orig = s.t.chunk;
  s.t.chunk = async (p, range, h, op, sig) => {
    if (first) {
      first = false;
      return r(409, {error: {code: 'offset_mismatch', message: 'x', details: {offset: 0}}});
    }
    return orig(p, range, h, op, sig);
  };
  await expect(resumableUpload({transport: s.t, media, settings, sleep})).resolves.toEqual(job);
});

test('guest token is sent on every call', async () => {
  const s = server({guest: true});
  await resumableUpload({transport: s.t, media, settings, sleep});
  expect(s.calls.filter(c => c.startsWith('HEAD') || c.includes('complete')).every(c => c.includes('guest') || c.startsWith('PATCH'))).toBe(true);
  expect(s.calls[s.calls.length - 1]).toContain('guest');
});

test('gives up after too many consecutive failures, and surfaces real errors immediately', async () => {
  const t: Transport = {
    json: async (m, p) => (p === '/uploads' ? r(201, status()) : r(200, null, {'upload-offset': '0'})),
    chunk: async () => {
      throw new ApiError('network', 'down');
    },
  };
  await expect(resumableUpload({transport: t, media, settings, sleep, maxFailures: 2})).rejects.toMatchObject({kind: 'network'});
  const t2: Transport = {json: async () => r(413, {error: {code: 'file_too_large', message: 'Too big', details: null}}), chunk: t.chunk};
  await expect(resumableUpload({transport: t2, media, settings, sleep})).rejects.toMatchObject({code: 'file_too_large'});
});

test('cancel stops before sending more bytes', async () => {
  const s = server();
  const ac = new AbortController();
  const chunk = s.t.chunk;
  s.t.chunk = async (...a) => {
    const res = await chunk(...a);
    ac.abort();
    return res;
  };
  await expect(resumableUpload({transport: s.t, media, settings, sleep, signal: ac.signal})).rejects.toMatchObject({kind: 'aborted'});
  expect(s.calls.filter(c => c.startsWith('PATCH')).length).toBe(1);
});
