import AsyncStorage from '@react-native-async-storage/async-storage';
import type {PickedMedia} from '@/media/limits';
import type {EnhanceSettings} from '@/state/draft';
import type {UploadSession} from './resumable';

const KEY = 'upload.pending';
const MAX_AGE_MS = 24 * 3600_000;

/** An unfinished resumable upload, kept so it can continue after the app is closed or killed. */
export type PendingUpload = {
  session: UploadSession;
  media: PickedMedia;
  settings: EnhanceSettings;
  idempotencyKey: string;
  savedAt: number;
};

export async function savePendingUpload(p: PendingUpload): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(p));
}

export async function clearPendingUpload(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}

/** The saved upload, unless it is too old (the server forgets unfinished uploads) or unreadable. */
export async function loadPendingUpload(now = Date.now()): Promise<PendingUpload | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) {
    return null;
  }
  try {
    const p = JSON.parse(raw) as PendingUpload;
    if (!p?.session?.uploadId || !p.media?.uri || now - p.savedAt > MAX_AGE_MS) {
      await clearPendingUpload();
      return null;
    }
    return p;
  } catch {
    await clearPendingUpload();
    return null;
  }
}

/** True when this file is the one the saved upload belongs to. */
export const isSameFile = (p: PendingUpload, m: PickedMedia) => p.media.uri === m.uri && p.media.sizeBytes === m.sizeBytes && p.media.name === m.name;
