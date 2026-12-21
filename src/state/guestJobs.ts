import AsyncStorage from '@react-native-async-storage/async-storage';

// Guests cannot list jobs (needs auth), so their recent job ids are kept on the device.
const KEY = 'guest.jobs';
const MAX = 20;

export type GuestJob = {id: string; name: string; createdAt: string};

export async function listGuestJobs(): Promise<GuestJob[]> {
  const raw = await AsyncStorage.getItem(KEY);
  try {
    return raw ? (JSON.parse(raw) as GuestJob[]) : [];
  } catch {
    return [];
  }
}

export async function addGuestJob(job: GuestJob): Promise<void> {
  const next = [job, ...(await listGuestJobs()).filter(j => j.id !== job.id)].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function removeGuestJob(id: string): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify((await listGuestJobs()).filter(j => j.id !== id)));
}

export async function clearGuestJobs(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
