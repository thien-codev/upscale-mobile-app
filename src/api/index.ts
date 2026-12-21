import type {z} from 'zod';
import type {components} from './schema';
import {ApiError} from './errors';
import {ApiClient, RequestOptions} from './client';
import {
  estimateSchema,
  supportedScalesSchema,
  transactionsSchema,
  walletSchema,
} from './schemas';

export * from './client';
export * from './errors';
export * from './schemas';

type S = components['schemas'];
export type TokenResponse = S['TokenResponse'];
export type UserResponse = S['UserResponse'];
export type ProcessingJob = S['ProcessingJobResponse'];
export type RegisterRequest = S['UserRegisterRequest'];
export type LoginRequest = S['UserLoginRequest'];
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
    me: () => c.request<UserResponse>('GET', `${base}/auth/me`, {auth: 'required'}),
    logout: () => c.request<void>('POST', `${base}/auth/logout`, {auth: 'required'}),

    supportedScales: async (fileType: 'image' | 'video', o?: RequestOptions) =>
      parse(
        supportedScalesSchema,
        await c.request('GET', `${base}/jobs/supported-scales`, {...o, query: {file_type: fileType}}),
      ),

    /** Guests may create scale-2 jobs; higher scales need a token, so it is sent when present. */
    createJob: (form: FormData, o?: RequestOptions) =>
      c.request<ProcessingJob>('POST', `${base}/jobs`, {...o, multipart: form, auth: 'optional', timeoutMs: o?.timeoutMs ?? 10 * 60 * 1000}),
    listJobs: (limit = 50, o?: RequestOptions) =>
      c.request<ProcessingJob[]>('GET', `${base}/jobs`, {...o, query: {limit}, auth: 'required'}),
    deleteAllJobs: () => c.request('DELETE', `${base}/jobs`, {auth: 'required'}),
    getJob: (id: string, o?: RequestOptions) =>
      c.request<ProcessingJob>('GET', `${base}/jobs/${id}`, {...o, auth: 'optional'}),
    deleteJob: (id: string) => c.request<void>('DELETE', `${base}/jobs/${id}`, {auth: 'required'}),
    cancelJob: (id: string) => c.request<void>('POST', `${base}/jobs/${id}/cancel`, {auth: 'required'}),

    wallet: async () => parse(walletSchema, await c.request('GET', `${base}/jobs/credits/wallet`, {auth: 'required'})),
    estimate: async (form: EstimateRequest, o?: RequestOptions) =>
      parse(
        estimateSchema,
        await c.request('POST', `${base}/jobs/credits/estimate`, {...o, form: form as Record<string, string | number | boolean | undefined>}),
      ),
    transactions: async (limit = 50, offset = 0) =>
      parse(
        transactionsSchema,
        await c.request('GET', `${base}/jobs/credits/transactions`, {query: {limit, offset}, auth: 'required'}),
      ),
  };
}
