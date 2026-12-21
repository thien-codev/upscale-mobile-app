import {useCallback, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import type {ProcessingJob} from '@/api';
import {api} from '@/api/instance';
import {listGuestJobs} from '@/state/guestJobs';
import {useSession} from '@/state/session';
import {jobPhase} from './jobStatus';

const isActive = (j: ProcessingJob) => ['queued', 'processing', 'unknown'].includes(jobPhase(j.status));

/**
 * The most recent job that is still running, so a person who left the Processing screen (or reopened
 * the app) can get back to it. Checked while Home is on screen, every 15 s.
 */
export function useActiveJob(): ProcessingJob | undefined {
  const authed = useSession(s => s.status === 'authed');
  const [guestIds, setGuestIds] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!authed) {
        listGuestJobs().then(jobs => setGuestIds(jobs.slice(0, 3).map(j => j.id)));
      }
    }, [authed]),
  );
  const q = useQuery({
    queryKey: ['jobs', 'active', authed, guestIds.join(',')],
    queryFn: async () => {
      if (authed) {
        return (await api.listJobs(10)).items.find(isActive) ?? null;
      }
      for (const id of guestIds) {
        const j = await api.getJob(id).catch(() => undefined);
        if (j && isActive(j)) {
          return j;
        }
      }
      return null;
    },
    enabled: authed || guestIds.length > 0,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  return q.data ?? undefined;
}
