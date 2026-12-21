import {ApiError, type ProcessingJob} from '@/api';
import {errorFromResponse} from '@/api/errors';
import type {PickedMedia} from '@/media/limits';
import type {EnhanceSettings} from '@/state/draft';

export type UploadArgs = {
  baseUrl: string;
  token: string | null;
  media: PickedMedia;
  settings: EnhanceSettings;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Same key across retries: the server returns the first job instead of charging twice. */
  idempotencyKey?: string;
};

/**
 * One multipart attempt over XMLHttpRequest, which reports real upload progress. React Native
 * streams `{uri, name, type}` file parts from disk, so large videos are not loaded into JS memory.
 */
export function uploadJobOnce(args: UploadArgs): Promise<ProcessingJob> {
  const {baseUrl, token, media, settings, onProgress, signal} = args;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError('aborted', 'Upload cancelled'));
      return;
    }
    const form = new FormData();
    form.append('file', {uri: media.uri, name: media.name, type: media.mimeType} as unknown as Blob);
    form.append('scale', String(settings.scale));
    form.append('denoise', String(settings.denoise));
    form.append('sharpening', String(settings.sharpening));
    form.append('face_enhance_enabled', String(settings.faceEnhance));
    form.append('output_format', settings.outputFormat);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${baseUrl}/api/v1/jobs`);
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    if (token && args.idempotencyKey) {
      xhr.setRequestHeader('Idempotency-Key', args.idempotencyKey);
    }
    xhr.timeout = args.timeoutMs ?? 10 * 60 * 1000;
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && e.total > 0) {
        onProgress?.(e.loaded / e.total);
      }
    };
    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort);
    const done = () => signal?.removeEventListener('abort', onAbort);

    xhr.onload = () => {
      done();
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) {
        onProgress?.(1);
        resolve(body as ProcessingJob);
      } else {
        reject(errorFromResponse(xhr.status, body));
      }
    };
    xhr.onerror = () => {
      done();
      reject(new ApiError('network', 'Network error. Check your connection.'));
    };
    xhr.ontimeout = () => {
      done();
      reject(new ApiError('timeout', 'The upload timed out'));
    };
    xhr.onabort = () => {
      done();
      reject(new ApiError('aborted', 'Upload cancelled'));
    };
    xhr.send(form);
  });
}

export type RetryDeps = {
  attempt: () => Promise<ProcessingJob>;
  /** Signed-in users: look for a job a timed-out attempt may already have created. */
  findExisting?: (since: number) => Promise<ProcessingJob | undefined>;
  onRetrying?: (attemptNumber: number, delayMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  now?: () => number;
};

const isTransient = (e: unknown) => e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout');

/** Retries transient network failures with exponential backoff (1 s, 2 s, ...). Never retries 4xx or user cancel. */
export async function uploadWithRetry(deps: RetryDeps): Promise<ProcessingJob> {
  const max = deps.maxAttempts ?? 3;
  const sleep = deps.sleep ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  let lastError: unknown;
  for (let n = 1; n <= max; n++) {
    const startedAt = now();
    try {
      return await deps.attempt();
    } catch (e) {
      lastError = e;
      if (!isTransient(e) || n === max) {
        throw e;
      }
      // Guard against duplicates: a timed-out request may have created the job server-side.
      const existing = await deps.findExisting?.(startedAt - 5000).catch(() => undefined);
      if (existing) {
        return existing;
      }
      const delay = 1000 * 2 ** (n - 1);
      deps.onRetrying?.(n + 1, delay);
      await sleep(delay);
    }
  }
  throw lastError;
}
