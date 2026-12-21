import {CameraRoll} from '@react-native-camera-roll/camera-roll';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';
import {ApiError} from '@/api';
import {api} from '@/api/instance';
import {getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';
import {jobHeaders} from '@/state/jobTokens';
import {hasRoomFor, RESULTS_DIR} from './storage';

// Result files live in `results/<jobId>.<ext>`, so they survive restarts and are reused instead of downloaded again.
const cached = new Map<string, string>(); // jobId -> file path

const resultPath = (jobId: string, ext: string) => `${RESULTS_DIR()}/${jobId}.${ext}`;

/** Deletes the cached result of one job (or of every job when no id is given). Never throws. */
export async function purgeDownloads(jobId?: string): Promise<void> {
  const entries = jobId ? [...cached].filter(([id]) => id === jobId) : [...cached];
  entries.forEach(([id]) => cached.delete(id));
  if (!jobId) {
    await ReactNativeBlobUtil.fs.unlink(RESULTS_DIR()).catch(() => undefined);
    return;
  }
  await Promise.all(entries.map(([, path]) => ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined)));
}

export type DownloadedResult = {path: string; uri: string; mimeType: string};

export function mimeFor(extension: string): string {
  if (['mp4', 'mov'].includes(extension)) {
    return 'video/mp4';
  }
  return `image/${extension === 'jpg' ? 'jpeg' : extension}`;
}

const asResult = (path: string, extension: string): DownloadedResult => ({path, uri: `file://${path}`, mimeType: mimeFor(extension)});

/** The already-downloaded file for this job, if it is still on disk. */
export async function getCachedResult(jobId: string, extension: string): Promise<DownloadedResult | undefined> {
  const path = cached.get(jobId) ?? resultPath(jobId, extension);
  try {
    if (await ReactNativeBlobUtil.fs.exists(path)) {
      cached.set(jobId, path);
      return asResult(path, extension);
    }
  } catch {
    // treat as missing
  }
  cached.delete(jobId);
  return undefined;
}

/**
 * Downloads the result into the cache with progress, or returns the cached copy. The signed
 * `download_url` (fresh for every attempt, since it expires in minutes) needs no header; if links
 * are unavailable the authenticated `/download` endpoint is used, with the bearer token or, for
 * guests, `X-Job-Token`. The file is written to a temporary name and renamed when complete.
 */
export async function downloadResult(
  jobId: string,
  opts: {extension: string; onProgress?: (f: number) => void; signal?: AbortSignal; expectedBytes?: number},
): Promise<DownloadedResult> {
  const hit = await getCachedResult(jobId, opts.extension);
  if (hit) {
    return hit;
  }
  if (!(await hasRoomFor(opts.expectedBytes ?? 0))) {
    throw new ApiError('client', 'Not enough free space on this device to save the result.', {code: 'no_space'});
  }

  let url: string;
  let headers: Record<string, string> = {};
  try {
    url = (await api.links(jobId, {signal: opts.signal})).download_url;
  } catch (e) {
    if (e instanceof ApiError && (e.kind === 'aborted' || e.kind === 'unauthorized' || e.kind === 'forbidden')) {
      throw e;
    }
    url = `${getApiBaseUrl()}/api/v1/jobs/${jobId}/download`;
    const token = getToken();
    headers = token ? {Authorization: `Bearer ${token}`} : {...jobHeaders(jobId)};
    if (!Object.keys(headers).length) {
      throw new ApiError('unauthorized', 'Could not get a download link for this result', {status: 401});
    }
  }

  const fs = ReactNativeBlobUtil.fs;
  if (!(await fs.isDir(RESULTS_DIR()))) {
    await fs.mkdir(RESULTS_DIR());
  }
  const finalPath = resultPath(jobId, opts.extension);
  const partPath = `${finalPath}.part`;
  const task = ReactNativeBlobUtil.config({fileCache: true, path: partPath}).fetch('GET', url, headers);
  task.progress({interval: 250}, (received, total) => {
    if (Number(total) > 0) {
      opts.onProgress?.(Number(received) / Number(total));
    }
  });
  opts.signal?.addEventListener('abort', () => task.cancel(() => undefined));
  try {
    const res = await task;
    const status = res.info().status;
    if (status >= 400) {
      await fs.unlink(partPath).catch(() => undefined);
      throw new ApiError(status === 401 ? 'unauthorized' : status === 404 ? 'not_found' : 'client', 'Could not download the result', {status});
    }
    await fs.mv(partPath, finalPath);
    cached.set(jobId, finalPath);
    return asResult(finalPath, opts.extension);
  } catch (e) {
    await fs.unlink(partPath).catch(() => undefined);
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
