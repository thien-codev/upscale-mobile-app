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
 * 2 s for the first 30 s, 5 s until 2 min, 10 s until 10 min, then 30 s (long video jobs can run for hours). Deliberately deterministic: react-query
 * restarts its interval timer whenever this value changes between renders, so random jitter would
 * keep resetting the timer and the next poll would never fire.
 */
export function pollIntervalMs(elapsedMs: number): number {
  return elapsedMs < 30_000 ? 2000 : elapsedMs < 120_000 ? 5000 : elapsedMs < 600_000 ? 10_000 : 30_000;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

/**
 * A rough, calm estimate. The backend's estimate is a straight-line guess and can jump, so it is
 * rounded (5 s steps under a minute, then minutes, then 5-minute steps) and never shown as a countdown.
 */
export function formatEstimate(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 45) {
    return 'less than a minute';
  }
  const min = Math.round(s / 60);
  if (min < 10) {
    return `about ${Math.max(1, min)} min`;
  }
  if (min < 60) {
    return `about ${Math.round(min / 5) * 5} min`;
  }
  const h = Math.floor(min / 60);
  const rest = Math.round((min % 60) / 15) * 15;
  return rest === 0 || rest === 60 ? `about ${h + (rest === 60 ? 1 : 0)} h` : `about ${h} h ${rest} min`;
}

export type ProgressView = {
  /** Undefined means "indeterminate": the bar slides instead of showing a number. */
  percent?: number;
  headline: string;
  /** Extra reassurance line, shown when nothing has changed for a while. */
  detail?: string;
};

/**
 * What to show while a job runs. Progress is 0% while the model loads and moves in whole percents,
 * so 0% reads as "Preparing", and a number that has not changed for a while is explained, never frozen.
 */
export function progressView(opts: {
  phase: JobPhase;
  percent: number;
  estimateSeconds?: number | null;
  /** Seconds since the percent last changed. */
  secondsSinceChange: number;
}): ProgressView {
  const {phase, percent, estimateSeconds, secondsSinceChange} = opts;
  if (phase === 'queued') {
    return {headline: 'Waiting in the queue', detail: 'Your file starts as soon as a worker is free.'};
  }
  if (percent <= 0) {
    return {headline: 'Preparing your file', detail: secondsSinceChange > 60 ? 'Loading the AI model. This can take a minute.' : undefined};
  }
  const est = estimateSeconds && estimateSeconds > 0 ? ` · ${formatEstimate(estimateSeconds)} left` : '';
  return {
    percent,
    headline: `Enhancing · ${Math.floor(percent)}%${est}`,
    detail: secondsSinceChange > 90 ? 'Still working. Large videos can sit on one number for a while.' : undefined,
  };
}
