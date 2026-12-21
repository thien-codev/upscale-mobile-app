import {useRef} from 'react';
import {useQuery} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {isTerminal, pollIntervalMs} from './jobStatus';

/**
 * Polls GET /jobs/{id}. Backs off over time, stops on a terminal status, and pauses while the app
 * is backgrounded (react-query's focus manager is wired to AppState in App.tsx).
 */
export function useJobPolling(jobId: string) {
  const startedAt = useRef(Date.now());
  return useQuery({
    queryKey: ['job', jobId],
    queryFn: ({signal}) => api.getJob(jobId, {signal}),
    refetchIntervalInBackground: false,
    refetchInterval: q => {
      const data = q.state.data;
      if (data && isTerminal(data.status)) {
        return false;
      }
      return pollIntervalMs(Date.now() - startedAt.current);
    },
    // Keep polling through brief network drops; the screen shows a stale notice via isError + data.
    retry: 3,
    retryDelay: attempt => Math.min(1000 * 2 ** attempt, 8000),
  });
}
