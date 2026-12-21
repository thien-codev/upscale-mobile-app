import {ApiError, type ProcessingJob} from '@/api';
import {errorFromResponse} from '@/api/errors';
import type {PickedMedia} from '@/media/limits';
import type {EnhanceSettings} from '@/state/draft';

export type HttpResponse = {status: number; headers: Record<string, string>; body: unknown};

/** Raw HTTP, injected so the protocol below can be tested without a network. */
export type Transport = {
  json(method: string, path: string, opts?: {json?: unknown; headers?: Record<string, string>}): Promise<HttpResponse>;
  /** Sends bytes [start, end) of the file as the raw body of PATCH `path`. */
  chunk(
    path: string,
    range: {start: number; end: number},
    headers: Record<string, string>,
    onProgress: (sentBytes: number) => void,
    signal?: AbortSignal,
  ): Promise<HttpResponse>;
};

export type ResumableArgs = {
  transport: Transport;
  media: PickedMedia;
  settings: EnhanceSettings;
  idempotencyKey?: string;
  onProgress?: (fraction: number) => void;
  /** Called once the server accepted the declaration (so a fallback must no longer be tried). */
  onCreated?: () => void;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
  /** Consecutive transient failures tolerated before giving up. */
  maxFailures?: number;
  /** Continue an upload the server already knows (after the app was closed). Falls back to a new upload if it is gone. */
  resume?: UploadSession;
  /** Called with everything needed to resume later, right after the server accepted the declaration. */
  onSession?: (s: UploadSession) => void;
};

/** What must be kept on the device to continue an upload after the app was killed. */
export type UploadSession = {uploadId: string; size: number; chunkSize: number; guestToken?: string | null};

type UploadStatus = {upload_id: string; size: number; offset: number; chunk_size: number; access_token?: string | null};

const isTransient = (e: unknown) =>
  e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout' || e.status === 429 || e.status === 503);

function ok(r: HttpResponse): HttpResponse {
  if (r.status >= 200 && r.status < 300) {
    return r;
  }
  throw errorFromResponse(r.status, r.body, r.headers['retry-after']);
}

/**
 * Resumable upload (backend `/uploads`): declare the file, send it in chunks at `Upload-Offset`,
 * continue from the server's offset after a dropped connection, then complete into a job.
 * Chunks can be repeated safely; `complete` is idempotent.
 */
export async function resumableUpload(a: ResumableArgs): Promise<ProcessingJob> {
  const {transport, media, settings} = a;
  const sleep = a.sleep ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  const maxFailures = a.maxFailures ?? 5;
  const aborted = () => a.signal?.aborted;
  const throwIfAborted = () => {
    if (aborted()) {
      throw new ApiError('aborted', 'Upload cancelled');
    }
  };

  throwIfAborted();
  let created: UploadStatus | undefined;
  if (a.resume) {
    // Ask the server how far it got; if it has forgotten this upload, start a new one.
    const known = a.resume;
    try {
      const r = await transport.json('HEAD', `/uploads/${known.uploadId}`, {headers: known.guestToken ? {'X-Job-Token': known.guestToken} : {}});
      if (r.status >= 200 && r.status < 300 && Number.isFinite(Number(r.headers['upload-offset']))) {
        created = {
          upload_id: known.uploadId,
          size: known.size,
          offset: Number(r.headers['upload-offset']),
          chunk_size: known.chunkSize,
          access_token: known.guestToken,
        };
      }
    } catch (e) {
      if (!(e instanceof ApiError) || !['not_found', 'client'].includes(e.kind)) {
        throw e;
      }
    }
  }
  if (!created) {
    created = ok(
      await transport.json('POST', '/uploads', {
        json: {
          filename: media.name,
          size: media.sizeBytes,
          scale: settings.scale,
          denoise: settings.denoise,
          sharpening: settings.sharpening,
          face_enhance_enabled: settings.faceEnhance,
          output_format: settings.outputFormat,
        },
      }),
    ).body as UploadStatus;
  }

  a.onCreated?.();
  a.onSession?.({uploadId: created.upload_id, size: created.size, chunkSize: created.chunk_size, guestToken: created.access_token});
  const id = created.upload_id;
  const base = `/uploads/${id}`;
  // Guests get a token once, at creation; every later call must carry it.
  const guest: Record<string, string> = created.access_token ? {'X-Job-Token': created.access_token} : {};
  const size = created.size;
  const chunkSize = Math.max(1, created.chunk_size);
  let offset = created.offset;
  let failures = 0;

  const serverOffset = async (): Promise<number> => {
    const r = ok(await transport.json('HEAD', base, {headers: guest}));
    return Number(r.headers['upload-offset']);
  };
  const backoff = (n: number, e?: unknown) => {
    const wait = e instanceof ApiError && e.retryAfterSeconds ? e.retryAfterSeconds * 1000 : Math.min(1000 * 2 ** (n - 1), 8000);
    return sleep(Math.min(wait, 60_000));
  };

  a.onProgress?.(size ? offset / size : 0);
  while (offset < size) {
    throwIfAborted();
    const end = Math.min(offset + chunkSize, size);
    const from = offset;
    try {
      const r = ok(
        await transport.chunk(
          base,
          {start: from, end},
          {...guest, 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream'},
          sent => a.onProgress?.(Math.min(1, (from + sent) / size)),
          a.signal,
        ),
      );
      offset = Number(r.headers['upload-offset'] ?? end);
      failures = 0;
      a.onProgress?.(offset / size);
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'aborted') {
        throw e;
      }
      if (e instanceof ApiError && e.status === 409 && e.code === 'offset_mismatch') {
        // The server knows better: continue from its offset.
        offset = typeof e.details?.offset === 'number' ? e.details.offset : await serverOffset();
        if (++failures > maxFailures) {
          throw e;
        }
        continue;
      }
      if (!isTransient(e) || ++failures > maxFailures) {
        throw e;
      }
      await backoff(failures, e);
      try {
        offset = await serverOffset(); // bytes of the cut chunk that did arrive are kept
      } catch (e2) {
        if (!isTransient(e2)) {
          throw e2;
        }
      }
    }
  }

  // Completing twice returns the same job, so transient failures are simply retried.
  for (let n = 1; ; n++) {
    throwIfAborted();
    try {
      const r = ok(
        await transport.json('POST', `${base}/complete`, {
          headers: {...guest, ...(a.idempotencyKey ? {'Idempotency-Key': a.idempotencyKey} : {})},
        }),
      );
      a.onProgress?.(1);
      return r.body as ProcessingJob;
    } catch (e) {
      if (!isTransient(e) || n > maxFailures) {
        throw e;
      }
      await backoff(n, e);
    }
  }
}

/** Good enough for an idempotency key: unique per upload attempt, reused across its retries. */
export const newIdempotencyKey = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
