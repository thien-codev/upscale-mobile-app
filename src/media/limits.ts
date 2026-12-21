// v1 defaults (decision in the upload-limits issue). The server owns the real limits; if/when it
// exposes them, override LIMITS from the response.
export const LIMITS = {
  image: {
    maxBytes: 25 * 1024 * 1024,
    maxMegapixels: 50,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  video: {
    maxBytes: 200 * 1024 * 1024,
    maxSeconds: 60,
    maxLongEdge: 1920,
    maxShortEdge: 1080,
    mimeTypes: ['video/mp4', 'video/quicktime'],
  },
} as const;

export type MediaKind = 'image' | 'video';

export type PickedMedia = {
  uri: string;
  name: string;
  mimeType: string;
  kind: MediaKind;
  sizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
};

const mb = (b: number) => Math.round(b / (1024 * 1024));

export function limitsSummary(): string {
  const i = LIMITS.image;
  const v = LIMITS.video;
  return `Images: JPG, PNG, WEBP up to ${mb(i.maxBytes)} MB. Videos: MP4, MOV up to ${mb(v.maxBytes)} MB, ${v.maxSeconds} s, 1080p.`;
}

/** Returns a user-facing reason the file cannot be uploaded, or undefined when it is acceptable. */
export function validateMedia(m: PickedMedia): string | undefined {
  if (m.kind === 'image') {
    const l = LIMITS.image;
    if (!(l.mimeTypes as readonly string[]).includes(m.mimeType)) {
      return `This image format isn't supported. Use JPG, PNG or WEBP.`;
    }
    if (m.sizeBytes > l.maxBytes) {
      return `This image is ${mb(m.sizeBytes)} MB. The limit is ${mb(l.maxBytes)} MB.`;
    }
    if (m.width && m.height && (m.width * m.height) / 1e6 > l.maxMegapixels) {
      return `This image is larger than ${l.maxMegapixels} megapixels.`;
    }
    return undefined;
  }
  const l = LIMITS.video;
  if (!(l.mimeTypes as readonly string[]).includes(m.mimeType)) {
    return `This video format isn't supported. Use MP4 or MOV.`;
  }
  if (m.sizeBytes > l.maxBytes) {
    return `This video is ${mb(m.sizeBytes)} MB. The limit is ${mb(l.maxBytes)} MB.`;
  }
  if (m.durationSeconds !== undefined && m.durationSeconds > l.maxSeconds) {
    return `This video is ${Math.round(m.durationSeconds)} s long. The limit is ${l.maxSeconds} s.`;
  }
  if (m.width && m.height) {
    const long = Math.max(m.width, m.height);
    const short = Math.min(m.width, m.height);
    if (long > l.maxLongEdge || short > l.maxShortEdge) {
      return `This video is larger than 1080p.`;
    }
  }
  return undefined;
}

export function formatBytes(b: number): string {
  if (b >= 1024 * 1024) {
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(b / 1024))} KB`;
}
