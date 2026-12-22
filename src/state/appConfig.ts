import {create} from 'zustand';
import type {AppConfig} from '@/config/appConfig';

/** The server's public config (features, limits), filled in once at start. Empty until it arrives. */
export const useAppConfig = create<{config: AppConfig | null}>(() => ({config: null}));
