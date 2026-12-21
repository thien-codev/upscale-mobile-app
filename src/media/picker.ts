import {launchImageLibrary, type Asset} from 'react-native-image-picker';
import type {MediaKind, PickedMedia} from './limits';

export function assetToMedia(a: Asset): PickedMedia | null {
  if (!a.uri || !a.type) {
    return null;
  }
  const kind: MediaKind = a.type.startsWith('video/') ? 'video' : 'image';
  const ext = a.type.split('/')[1] ?? 'bin';
  return {
    uri: a.uri,
    name: a.fileName ?? `upload.${ext}`,
    mimeType: a.type,
    kind,
    sizeBytes: a.fileSize ?? 0,
    width: a.width,
    height: a.height,
    durationSeconds: a.duration,
  };
}

export type PickResult = {media: PickedMedia} | {cancelled: true} | {error: string};

/**
 * Opens the system photo picker (PHPicker on iOS, Photo Picker on Android 13+), which needs no
 * library permission. HEIC is converted to a compatible format by the picker on iOS.
 */
export async function pickMedia(): Promise<PickResult> {
  const res = await launchImageLibrary({
    mediaType: 'mixed',
    selectionLimit: 1,
    includeExtra: true,
    assetRepresentationMode: 'compatible',
  });
  if (res.didCancel) {
    return {cancelled: true};
  }
  if (res.errorCode) {
    return {error: res.errorMessage ?? 'Could not open your photos'};
  }
  const media = res.assets?.[0] ? assetToMedia(res.assets[0]) : null;
  return media ? {media} : {error: 'Could not read the selected file'};
}
