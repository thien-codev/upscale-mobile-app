import {useCallback, useRef, useState} from 'react';
import {ApiError, type ProcessingJob} from '@/api';
import {api} from '@/api/instance';
import {userMessage} from '@/i18n/errors';
import {getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';
import type {PickedMedia} from '@/media/limits';
import type {EnhanceSettings} from '@/state/draft';
import {addGuestJob} from '@/state/guestJobs';
import {newIdempotencyKey, resumableUpload} from '@/upload/resumable';
import {createDeviceTransport} from '@/upload/transport';
import {uploadJobOnce, uploadWithRetry} from '@/upload/uploadJob';

/** Files at least this big go through the resumable `/uploads` protocol. */
export const RESUMABLE_MIN_BYTES = 10 * 1024 * 1024;

export type UploadState =
  | {phase: 'idle'}
  | {phase: 'uploading'; progress: number}
  | {phase: 'retrying'; attempt: number}
  | {phase: 'error'; message: string; code?: string};

export function useUpload() {
  const [state, setState] = useState<UploadState>({phase: 'idle'});
  const controller = useRef<AbortController | null>(null);

  const start = useCallback(async (media: PickedMedia, settings: EnhanceSettings): Promise<ProcessingJob | null> => {
    const ac = new AbortController();
    controller.current = ac;
    setState({phase: 'uploading', progress: 0});
    const token = getToken();
    const idempotencyKey = newIdempotencyKey();
    const multipart = () =>
      uploadWithRetry({
        attempt: () =>
          uploadJobOnce({
            baseUrl: getApiBaseUrl(),
            token,
            media,
            settings,
            idempotencyKey,
            signal: ac.signal,
            onProgress: progress => setState({phase: 'uploading', progress}),
          }),
        // Signed-in only: the list endpoint needs auth.
        findExisting: token
          ? async since => (await api.listJobs(5)).items.find(j => j.input_filename === media.name && Date.parse(j.created_at) >= since)
          : undefined,
        onRetrying: attempt => setState({phase: 'retrying', attempt}),
      });
    try {
      let job: ProcessingJob;
      if (media.sizeBytes >= RESUMABLE_MIN_BYTES) {
        let created = false;
        try {
          job = await resumableUpload({
            transport: createDeviceTransport(media.uri),
            media,
            settings,
            idempotencyKey: token ? idempotencyKey : undefined,
            signal: ac.signal,
            onCreated: () => {
              created = true;
            },
            onProgress: progress => setState({phase: 'uploading', progress}),
          });
        } catch (e) {
          // An older server without /uploads: fall back to the single multipart request.
          if (!created && e instanceof ApiError && (e.status === 404 || e.status === 405 || e.status === 501)) {
            job = await multipart();
          } else {
            throw e;
          }
        }
      } else {
        job = await multipart();
      }
      if (!token) {
        await addGuestJob({id: job.id, name: job.input_filename, createdAt: job.created_at});
      }
      setState({phase: 'idle'});
      return job;
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'aborted') {
        setState({phase: 'idle'});
      } else {
        const message =
          e instanceof ApiError && e.kind === 'unauthorized' && !token
            ? 'Sign in to use this upscale size.'
            : userMessage(e, 'Upload failed. Try again.');
        setState({phase: 'error', message, code: e instanceof ApiError ? e.code : undefined});
      }
      return null;
    } finally {
      controller.current = null;
    }
  }, []);

  const cancel = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => setState({phase: 'idle'}), []);
  return {state, start, cancel, reset};
}
