import ReactNativeBlobUtil from 'react-native-blob-util';
import {ApiError} from '@/api';
import {getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';
import type {HttpResponse, Transport} from './resumable';

const lower = (h: Record<string, string> | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(h ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));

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
    async json(method, path, opts = {}): Promise<HttpResponse> {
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
    },

    async chunk(path, {start, end}, headers, onProgress, signal): Promise<HttpResponse> {
      if (signal?.aborted) {
        throw new ApiError('aborted', 'Upload cancelled');
      }
      const slice = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/chunk-${Date.now()}-${start}`;
      await ReactNativeBlobUtil.fs.slice(filePath, slice, start, end);
      const task = ReactNativeBlobUtil.config({timeout: 120_000}).fetch(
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
    },
  };
}
