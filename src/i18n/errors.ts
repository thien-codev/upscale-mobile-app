import {ApiError} from '@/api';

// All user-facing error copy lives here (one place to review and, later, translate).
export const strings = {
  offline: 'No connection. Check your internet and try again.',
  timeout: 'The request took too long. Try again.',
  server: 'The server is having problems. Try again in a moment.',
  maintenance: 'The service is temporarily unavailable. We will keep trying.',
  sessionExpired: 'Your session has expired. Sign in again.',
  forbidden: 'You do not have access to this.',
  notFound: 'We could not find that.',
  insufficientCredits: 'You do not have enough credits for this.',
  rateLimited: 'Too many requests. Wait a moment and try again.',
  concurrentJobs: 'You already have the maximum number of jobs running. Wait for one to finish.',
  planSize: 'This size is not available on your plan.',
  planBatch: 'This many files at once is not available on your plan.',
  unknown: 'Something went wrong. Try again.',
} as const;

const byCode: Record<string, string> = {
  insufficient_credits: strings.insufficientCredits,
  rate_limited: strings.rateLimited,
  concurrent_job_limit: strings.concurrentJobs,
  plan_resolution_limit: strings.planSize,
  plan_batch_limit: strings.planBatch,
  token_expired: strings.sessionExpired,
  invalid_token: strings.sessionExpired,
  not_authenticated: strings.sessionExpired,
};

/** The message to show a person for any error. `fallback` is used when nothing better is known. */
export function userMessage(e: unknown, fallback: string = strings.unknown): string {
  if (!(e instanceof ApiError)) {
    return fallback;
  }
  if (e.code === 'file_too_large') {
    const mb = e.details?.max_mb;
    return typeof mb === 'number' ? `This file is larger than the ${mb} MB limit.` : 'This file is too large.';
  }
  if (e.status === 429 && e.retryAfterSeconds) {
    return `Too many requests. Try again in ${e.retryAfterSeconds} s.`;
  }
  if (e.code && byCode[e.code]) {
    return byCode[e.code];
  }
  switch (e.kind) {
    case 'network':
      return strings.offline;
    case 'timeout':
      return strings.timeout;
    case 'server':
      return e.status === 503 ? strings.maintenance : strings.server;
    case 'unauthorized':
      return strings.sessionExpired;
    case 'forbidden':
      return strings.forbidden;
    case 'not_found':
      return strings.notFound;
    case 'validation':
    case 'client':
      return e.message || fallback; // the backend's message is meant for people
    default:
      return fallback;
  }
}
