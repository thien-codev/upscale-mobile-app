import ReactNativeBlobUtil from 'react-native-blob-util';

const MB = 1024 * 1024;
export const RESULTS_DIR = () => `${ReactNativeBlobUtil.fs.dirs.CacheDir}/results`;
/** Where the system picker leaves its copies on Android. iOS keeps them under the temp directory. */
const PICKER_DIRS = () => [`${ReactNativeBlobUtil.fs.dirs.CacheDir}/rn_image_picker_lib_temp`];

export type CacheFile = {path: string; size: number; lastModified: number};

/** Oldest files first are removed until the total fits `maxBytes`; files older than `maxAgeMs` always go. Pure so it can be tested. */
export function chooseFilesToDelete(files: CacheFile[], opts: {maxBytes: number; maxAgeMs: number; now: number; keep?: Set<string>}): string[] {
  const keep = opts.keep ?? new Set<string>();
  const doomed = new Set<string>();
  let total = files.reduce((n, f) => n + f.size, 0);
  const oldestFirst = [...files].sort((a, b) => a.lastModified - b.lastModified);
  for (const f of oldestFirst) {
    if (keep.has(f.path)) {
      continue;
    }
    if (opts.now - f.lastModified > opts.maxAgeMs || total > opts.maxBytes) {
      doomed.add(f.path);
      total -= f.size;
    }
  }
  return [...doomed];
}

async function listDir(dir: string): Promise<CacheFile[]> {
  const fs = ReactNativeBlobUtil.fs;
  if (!(await fs.exists(dir))) {
    return [];
  }
  const names = await fs.ls(dir);
  const out: CacheFile[] = [];
  for (const n of names) {
    try {
      const st = await fs.stat(`${dir}/${n}`);
      if (st.type === 'file') {
        out.push({path: st.path, size: Number(st.size), lastModified: Number(st.lastModified)});
      }
    } catch {
      // vanished while listing
    }
  }
  return out;
}

/**
 * Keeps the cache bounded: results above 500 MB (oldest first) or older than 7 days, and picker
 * copies older than a day. Never throws.
 */
export async function pruneCaches(keep: Set<string> = new Set(), now = Date.now()): Promise<void> {
  try {
    const results = await listDir(RESULTS_DIR());
    const picker = (await Promise.all(PICKER_DIRS().map(listDir))).flat();
    const doomed = [
      ...chooseFilesToDelete(results, {maxBytes: 500 * MB, maxAgeMs: 7 * 24 * 3600_000, now, keep}),
      ...chooseFilesToDelete(picker, {maxBytes: 200 * MB, maxAgeMs: 24 * 3600_000, now, keep}),
    ];
    await Promise.all(doomed.map(p => ReactNativeBlobUtil.fs.unlink(p).catch(() => undefined)));
  } catch {
    // cache cleanup is best effort
  }
}

/** Free bytes in app storage, or undefined when the platform will not say. */
export async function freeBytes(): Promise<number | undefined> {
  try {
    const d = (await ReactNativeBlobUtil.fs.df()) as {free?: number; internal_free?: number};
    const v = Number(d.internal_free ?? d.free);
    return Number.isFinite(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Enough room for `needed` bytes plus 50 MB of headroom (unknown free space passes). */
export async function hasRoomFor(needed: number): Promise<boolean> {
  const free = await freeBytes();
  return free === undefined || free > needed + 50 * MB;
}
