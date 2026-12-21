// Guests (no account) get an `access_token` with each job and must send it as `X-Job-Token` on
// status, links, download and cancel. Kept in memory for fast sync access; persisted with guestJobs.
const tokens = new Map<string, string>();

export function rememberJobToken(jobId: string, token?: string | null): void {
  if (token) {
    tokens.set(jobId, token);
  }
}

export function forgetJobToken(jobId?: string): void {
  if (jobId) {
    tokens.delete(jobId);
  } else {
    tokens.clear();
  }
}

/** `{X-Job-Token}` for a guest job, or undefined when there is none (signed-in jobs use the bearer token). */
export function jobHeaders(jobId: string): Record<string, string> | undefined {
  const t = tokens.get(jobId);
  return t ? {'X-Job-Token': t} : undefined;
}
