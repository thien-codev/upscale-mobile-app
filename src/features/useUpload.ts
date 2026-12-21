import {useCallback, useRef, useState} from 'react';
import {ApiError, type ProcessingJob} from '@/api';
import {api} from '@/api/instance';
import {getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';
import type {PickedMedia} from '@/media/limits';
import type {EnhanceSettings} from '@/state/draft';
import {addGuestJob} from '@/state/guestJobs';
import {uploadJobOnce, uploadWithRetry} from '@/upload/uploadJob';

export type UploadState =
  | {phase: 'idle'}
  | {phase: 'uploading'; progress: number}
  | {phase: 'retrying'; attempt: number}
  | {phase: 'error'; message: string};

export function useUpload() {
  const [state, setState] = useState<UploadState>({phase: 'idle'});
  const controller = useRef<AbortController | null>(null);

  const start = useCallback(async (media: PickedMedia, settings: EnhanceSettings): Promise<ProcessingJob | null> => {
    const ac = new AbortController();
    controller.current = ac;
    setState({phase: 'uploading', progress: 0});
    const token = getToken();
    try {
      const job = await uploadWithRetry({
        attempt: () =>
          uploadJobOnce({
            baseUrl: getApiBaseUrl(),
            token,
            media,
            settings,
            signal: ac.signal,
            onProgress: progress => setState({phase: 'uploading', progress}),
          }),
        // Signed-in only: the list endpoint needs auth.
        findExisting: token
          ? async since => (await api.listJobs(5)).items.find(j => j.input_filename === media.name && Date.parse(j.created_at) >= since)
          : undefined,
        onRetrying: attempt => setState({phase: 'retrying', attempt}),
      });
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
          e instanceof ApiError
            ? e.kind === 'unauthorized'
              ? 'Sign in to use this upscale size.'
              : e.message
            : 'Upload failed. Try again.';
        setState({phase: 'error', message});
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
