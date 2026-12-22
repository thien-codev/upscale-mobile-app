import ReactNativeBlobUtil from 'react-native-blob-util';
import {ApiError} from '@/api';
import {getToken, refreshAccessToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';
import type {HttpResponse, Transport} from './resumable';

const lower = (h: Record<string, string> | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(h ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));

/** Slow links need longer than the 2 minutes a fast one does: allow time for at least 24 KiB/s, up to 10 minutes. */
export const chunkTimeoutMs = (bytes: number) => Math.min(10 * 60_000, Math.max(120_000, Math.ceil(bytes / (24 * 1024)) * 1000));

/** Access tokens last 15 minutes, so a long upload meets a 401: refresh once and send the same request again. */
async function withRefresh(run: () => Promise<HttpResponse>, hadToken: () => boolean): Promise<HttpResponse> {
  const first = await run();
  if (first.status === 401 && hadToken() && (await refreshAccessToken())) {
    return run();
  }
  return first;
}

const parse = (text: string): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

/** Device transport: `fetch` for JSON calls; blob-util streams each file slice from disk (no JS memory copy). */
export function createDeviceTransport(mediaUri: string): Transport {
  const url = (path: string) => `${getApiBaseUrl()}/api/v1${path}`;
  const auth = (): Record<string, string> => {
    const t = getToken();
    return t ? {Authorization: `Bearer ${t}`} : {};
  };
  const filePath = mediaUri.replace(/^file:\/\//, '');

  return {
    json(method, path, opts = {}): Promise<HttpResponse> {
      const once = async (): Promise<HttpResponse> => {
        const headers: Record<string, string> = {Accept: 'application/json', ...auth(), ...opts.headers};
        if (opts.json !== undefined) {
          headers['Content-Type'] = 'application/json';
        }
        try {
          const res = await fetch(url(path), {method, headers, body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined});
          const out: Record<string, string> = {};
          res.headers.forEach((v, k) => {
            out[k.toLowerCase()] = v;
          });
          return {status: res.status, headers: out, body: method === 'HEAD' ? null : parse(await res.text())};
        } catch {
          throw new ApiError('network', 'Network error. Check your connection.');
        }
      };
      return withRefresh(once, () => !!getToken());
    },

    chunk(path, range, headers, onProgress, signal): Promise<HttpResponse> {
      return withRefresh(() => sendChunk(path, range, headers, onProgress, signal), () => !!getToken());
    },
  };

  async function sendChunk(
    path: string,
    {start, end}: {start: number; end: number},
    headers: Record<string, string>,
    onProgress: (sentBytes: number) => void,
    signal?: AbortSignal,
  ): Promise<HttpResponse> {
    if (signal?.aborted) {
      throw new ApiError('aborted', 'Upload cancelled');
    }
    const slice = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/chunk-${Date.now()}-${start}`;
    await ReactNativeBlobUtil.fs.slice(filePath, slice, start, end);
    const task = ReactNativeBlobUtil.config({timeout: chunkTimeoutMs(end - start)}).fetch(
      'PATCH',
      url(path),
      {...auth(), ...headers},
      ReactNativeBlobUtil.wrap(slice),
    );
    task.uploadProgress({interval: 250}, (written: number) => onProgress(written));
    const cancel = () => task.cancel();
    signal?.addEventListener('abort', cancel);
    try {
      const res = await task;
      const info = res.info();
      return {status: info.status, headers: lower(info.headers), body: parse(await res.text())};
    } catch {
      if (signal?.aborted) {
        throw new ApiError('aborted', 'Upload cancelled');
      }
      throw new ApiError('network', 'Network error. Check your connection.');
    } finally {
      signal?.removeEventListener('abort', cancel);
      ReactNativeBlobUtil.fs.unlink(slice).catch(() => undefined);
    }
  }
}
