import {create} from 'zustand';
import type {PickedMedia} from '@/media/limits';

export type EnhanceSettings = {
  scale: number;
  denoise: number;
  sharpening: number;
  faceEnhance: boolean;
  outputFormat: 'png' | 'jpg' | 'webp';
};

// Design defaults: 4x, denoising 40, sharpening 30, face enhancement on, PNG.
export const DEFAULT_SETTINGS: EnhanceSettings = {
  scale: 4,
  denoise: 40,
  sharpening: 30,
  faceEnhance: true,
  outputFormat: 'png',
};

type DraftState = {
  media: PickedMedia | null;
  settings: EnhanceSettings;
  setMedia: (m: PickedMedia | null) => void;
  patchSettings: (p: Partial<EnhanceSettings>) => void;
  reset: () => void;
};

export const useDraft = create<DraftState>(set => ({
  media: null,
  settings: DEFAULT_SETTINGS,
  setMedia: media => set({media}),
  patchSettings: p => set(s => ({settings: {...s.settings, ...p}})),
  reset: () => set({media: null, settings: DEFAULT_SETTINGS}),
}));
