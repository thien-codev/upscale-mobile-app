// `status` is a free string in the spec. These sets cover the likely values; anything else is
// treated as non-terminal and polling continues (see backend-dependency issue).
export type JobPhase = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'unknown';

export function jobPhase(status: string): JobPhase {
  switch (status.toLowerCase()) {
    case 'pending':
    case 'queued':
    case 'waiting':
      return 'queued';
    case 'processing':
    case 'running':
    case 'in_progress':
      return 'processing';
    case 'completed':
    case 'complete':
    case 'succeeded':
    case 'success':
    case 'done':
      return 'completed';
    case 'failed':
    case 'error':
      return 'failed';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    default:
      return 'unknown';
  }
}

export const isTerminal = (status: string) => ['completed', 'failed', 'cancelled'].includes(jobPhase(status));

/**
 * 2 s for the first 30 s, 5 s until 2 min, then 10 s. Deliberately deterministic: react-query
 * restarts its interval timer whenever this value changes between renders, so random jitter would
 * keep resetting the timer and the next poll would never fire.
 */
export function pollIntervalMs(elapsedMs: number): number {
  return elapsedMs < 30_000 ? 2000 : elapsedMs < 120_000 ? 5000 : 10_000;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}
