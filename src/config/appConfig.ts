import {z} from 'zod';
import {ApiError} from '@/api';
import {apiClient} from '@/api/instance';
import {version as APP_VERSION} from '../../package.json';

export {APP_VERSION};

const appConfigSchema = z
  .object({
    minimum_app_version: z.string(),
    latest_app_version: z.string().nullish(),
    ios_store_url: z.string().nullish(),
    android_store_url: z.string().nullish(),
    features: z.record(z.string(), z.boolean()).default({}),
    limits: z.record(z.string(), z.number()).default({}),
  })
  .passthrough();
export type AppConfig = z.infer<typeof appConfigSchema>;

export async function fetchAppConfig(): Promise<AppConfig> {
  const raw = await apiClient.request('GET', '/api/v1/app/config', {timeoutMs: 8000});
  const r = appConfigSchema.safeParse(raw);
  if (!r.success) {
    throw new ApiError('parse', 'Unexpected response from the server');
  }
  return r.data;
}

/** Negative when a < b, 0 when equal, positive when a > b. Compares numeric dotted versions. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map(n => parseInt(n, 10) || 0);
  const pb = b.split(/[.-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) {
      return d;
    }
  }
  return 0;
}

/** True when this app is older than the server's minimum supported version. */
export const needsUpdate = (current: string, minimum: string) => compareVersions(current, minimum) < 0;
