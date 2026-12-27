import type {z} from 'zod';
import type {components} from './schema';
import {ApiError} from './errors';
import {ApiClient, RequestOptions} from './client';
import {jobHeaders} from '@/state/jobTokens';
import {
  type TokenResponse,
  checkoutSchema,
  linksSchema,
  estimateSchema,
  plansSchema,
  tokenSchema,
  supportedScalesSchema,
  transactionsSchema,
  walletSchema,
} from './schemas';

export * from './client';
export * from './errors';
export * from './schemas';

type S = components['schemas'];
export type UserResponse = S['UserResponse'];
/** The generated spec predates these fields (see backend MOBILE_API.md). */
export type ProcessingJob = S['ProcessingJobResponse'] & {
  /** Guests only, returned once at creation: send as `X-Job-Token`. */
  access_token?: string | null;
  /** False once the stored result was deleted (retention) or the job did not complete. */
  result_available?: boolean;
  file_retention_hours?: number | null;
};
export type RegisterRequest = S['UserRegisterRequest'];
/** The backend accepts a username or an email in `username` (`email` is kept for older clients). */
export type LoginRequest = {username: string; password: string};
type EstimateBody = S['Body_estimate_credits_api_v1_jobs_credits_estimate_post'];
/** Only `file_size_mb` is required; the server fills the other defaults. */
export type EstimateRequest = Partial<EstimateBody> & Pick<EstimateBody, 'file_size_mb'>;

function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new ApiError('parse', 'Unexpected response from the server');
  }
  return r.data;
}

/** Endpoint functions. `/jobs/debug-create` is intentionally not exposed. */
export function createEndpoints(c: ApiClient) {
  const base = '/api/v1';
  return {
    health: () => c.request('GET', '/health'),

    register: (body: RegisterRequest) => c.request<TokenResponse>('POST', `${base}/auth/register`, {json: body}),
    login: (body: LoginRequest) => c.request<TokenResponse>('POST', `${base}/auth/login`, {json: body}),
    /** Sign in with the ID token from the Google Sign-In SDK. */
    googleToken: async (idToken: string) =>
      parse(tokenSchema, await c.request('POST', `${base}/auth/google/token`, {json: {id_token: idToken}})),
    /** Sign in with the identity token from Sign in with Apple (name is sent only on the first sign-in). */
    appleSignIn: async (body: {identity_token: string; first_name?: string | null; last_name?: string | null}) =>
      parse(tokenSchema, await c.request('POST', `${base}/auth/apple`, {json: body})),
    me: () => c.request<UserResponse>('GET', `${base}/auth/me`, {auth: 'required'}),
    logout: (refreshToken?: string | null) =>
      c.request<void>('POST', `${base}/auth/logout`, {auth: 'required', json: {refresh_token: refreshToken ?? ''}}),
    /** Rotates the pair: the old refresh token is dead after this call. */
    refresh: async (refreshToken: string) =>
      parse(tokenSchema, await c.request('POST', `${base}/auth/refresh`, {json: {refresh_token: refreshToken}})),

    supportedScales: async (fileType: 'image' | 'video', o?: RequestOptions) =>
      parse(
        supportedScalesSchema,
        await c.request('GET', `${base}/jobs/supported-scales`, {...o, query: {file_type: fileType}}),
      ),

    /** Guests may create scale-2 jobs; higher scales need a token, so it is sent when present. */
    createJob: (form: FormData, o?: RequestOptions) =>
      c.request<ProcessingJob>('POST', `${base}/jobs`, {...o, multipart: form, auth: 'optional', timeoutMs: o?.timeoutMs ?? 10 * 60 * 1000}),
    listJobs: (limit = 50, cursor?: string, o?: RequestOptions) =>
      c.request<{items: ProcessingJob[]; next_cursor?: string | null}>('GET', `${base}/jobs`, {...o, query: {limit, cursor}, auth: 'required'}),
    deleteAllJobs: () => c.request('DELETE', `${base}/jobs`, {auth: 'required'}),
    getJob: (id: string, o?: RequestOptions) =>
      c.request<ProcessingJob>('GET', `${base}/jobs/${id}`, {...o, headers: {...jobHeaders(id), ...o?.headers}, auth: 'optional'}),
    /** Signed preview, thumbnail and download URLs for a finished job (guests send their job token). */
    links: async (id: string, o?: RequestOptions) =>
      parse(linksSchema, await c.request('GET', `${base}/jobs/${id}/links`, {...o, headers: {...jobHeaders(id), ...o?.headers}, auth: 'optional'})),
    deleteJob: (id: string) => c.request<void>('DELETE', `${base}/jobs/${id}`, {auth: 'required'}),
    cancelJob: (id: string) => c.request<void>('POST', `${base}/jobs/${id}/cancel`, {auth: 'optional', headers: jobHeaders(id)}),

    wallet: async () => parse(walletSchema, await c.request('GET', `${base}/jobs/credits/wallet`, {auth: 'required'})),
    estimate: async (form: EstimateRequest, o?: RequestOptions) =>
      parse(
        estimateSchema,
        await c.request('POST', `${base}/jobs/credits/estimate`, {...o, form: form as Record<string, string | number | boolean | undefined>}),
      ),
    transactions: async (limit = 50, cursor?: string) =>
      parse(
        transactionsSchema,
        await c.request('GET', `${base}/jobs/credits/transactions`, {query: {limit, cursor}, auth: 'required'}),
      ),

    plans: async () => parse(plansSchema, await c.request('GET', `${base}/billing/plans`)),
    /** Stripe Checkout (hosted page): open `checkout_url` in the system browser. */
    checkoutCredits: async (pack: string) =>
      parse(checkoutSchema, await c.request('POST', `${base}/billing/checkout`, {auth: 'required', json: {kind: 'credits', pack}})),
  };
}
