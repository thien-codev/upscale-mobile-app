import AsyncStorage from '@react-native-async-storage/async-storage';
import {forgetJobToken, rememberJobToken} from './jobTokens';

// Guests cannot list jobs (needs auth), so their recent job ids are kept on the device.
const KEY = 'guest.jobs';
const MAX = 20;

/** `token` is the job's guest access token (X-Job-Token); without it the job cannot be read again. */
export type GuestJob = {id: string; name: string; createdAt: string; token?: string};

export async function listGuestJobs(): Promise<GuestJob[]> {
  const raw = await AsyncStorage.getItem(KEY);
  try {
    const jobs = raw ? (JSON.parse(raw) as GuestJob[]) : [];
    jobs.forEach(j => rememberJobToken(j.id, j.token));
    return jobs;
  } catch {
    return [];
  }
}

export async function addGuestJob(job: GuestJob): Promise<void> {
  rememberJobToken(job.id, job.token);
  const next = [job, ...(await listGuestJobs()).filter(j => j.id !== job.id)].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function removeGuestJob(id: string): Promise<void> {
  forgetJobToken(id);
  await AsyncStorage.setItem(KEY, JSON.stringify((await listGuestJobs()).filter(j => j.id !== id)));
}

export async function clearGuestJobs(): Promise<void> {
  forgetJobToken();
  await AsyncStorage.removeItem(KEY);
}
