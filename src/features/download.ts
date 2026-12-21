import {CameraRoll} from '@react-native-camera-roll/camera-roll';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';
import {ApiError} from '@/api';
import {getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';

// Result files cached on the device are tracked so they can be removed on sign-out and when a job is deleted.
const cached = new Map<string, string>(); // jobId -> file path

/** Deletes the cached result of one job (or of every job when no id is given). Never throws. */
export async function purgeDownloads(jobId?: string): Promise<void> {
  const entries = jobId ? [...cached].filter(([id]) => id === jobId) : [...cached];
  await Promise.all(
    entries.map(async ([id, path]) => {
      cached.delete(id);
      await ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
    }),
  );
}

export type DownloadedResult = {path: string; uri: string; mimeType: string};

/** Streams the result to the cache directory with progress. The endpoint needs a bearer token. */
export async function downloadResult(
  jobId: string,
  opts: {extension: string; onProgress?: (f: number) => void; signal?: AbortSignal},
): Promise<DownloadedResult> {
  const token = getToken();
  if (!token) {
    throw new ApiError('unauthorized', 'Sign in to download your result', {status: 401});
  }
  const task = ReactNativeBlobUtil.config({fileCache: true, appendExt: opts.extension}).fetch(
    'GET',
    `${getApiBaseUrl()}/api/v1/jobs/${jobId}/download`,
    {Authorization: `Bearer ${token}`},
  );
  task.progress({interval: 250}, (received, total) => {
    if (total > 0) {
      opts.onProgress?.(Number(received) / Number(total));
    }
  });
  opts.signal?.addEventListener('abort', () => task.cancel(() => undefined));
  try {
    const res = await task;
    if (res.info().status >= 400) {
      throw new ApiError(res.info().status === 401 ? 'unauthorized' : 'client', 'Could not download the result', {
        status: res.info().status,
      });
    }
    const path = res.path();
    if (!path) {
      throw new ApiError('client', 'Could not save the download');
    }
    cached.set(jobId, path);
    const isVideo = ['mp4', 'mov'].includes(opts.extension);
    return {path, uri: `file://${path}`, mimeType: isVideo ? 'video/mp4' : `image/${opts.extension === 'jpg' ? 'jpeg' : opts.extension}`};
  } catch (e) {
    if (e instanceof ApiError) {
      throw e;
    }
    throw new ApiError(opts.signal?.aborted ? 'aborted' : 'network', 'Download failed. Check your connection.');
  }
}

/** Saves to Photos (iOS add-only) / MediaStore (Android 10+, no permission needed). */
export async function saveToLibrary(file: DownloadedResult): Promise<void> {
  await CameraRoll.saveAsset(file.uri, {type: file.mimeType.startsWith('video') ? 'video' : 'photo'});
}

export async function shareFile(file: DownloadedResult): Promise<void> {
  await Share.open({url: file.uri, type: file.mimeType, failOnCancel: false});
}
