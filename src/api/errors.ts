export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'validation' // 422
  | 'unauthorized' // 401
  | 'forbidden' // 403
  | 'not_found' // 404
  | 'client' // other 4xx
  | 'server' // 5xx
  | 'parse'; // response did not match the expected shape

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  /** Backend error code (`token_expired`, `insufficient_credits`, ...), when sent. */
  readonly code?: string;
  /** Backend `details` object, when sent. */
  readonly details?: Record<string, unknown> | null;
  /** For 422: field name (last element of `loc`) to messages. */
  readonly fieldErrors: Record<string, string[]>;
  /** Seconds from a `Retry-After` header (429/503), when sent. */
  readonly retryAfterSeconds?: number;

  constructor(
    kind: ApiErrorKind,
    message: string,
    opts: {status?: number; fieldErrors?: Record<string, string[]>; code?: string; details?: Record<string, unknown> | null; retryAfterSeconds?: number} = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = opts.status;
    this.code = opts.code;
    this.details = opts.details;
    this.fieldErrors = opts.fieldErrors ?? {};
    this.retryAfterSeconds = opts.retryAfterSeconds;
  }
}

type ValidationDetail = {loc?: (string | number)[]; msg?: string};

export function fieldErrorsFromDetail(detail: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!Array.isArray(detail)) {
    return out;
  }
  for (const d of detail as (ValidationDetail & {field?: string; message?: string})[]) {
    const loc = d.loc ?? [];
    const field = String(d.field ?? loc[loc.length - 1] ?? '_');
    (out[field] ??= []).push(d.msg ?? d.message ?? 'Invalid value');
  }
  return out;
}

type Envelope = {code?: string; message?: string; details?: Record<string, unknown> | null};

/** Reads `{error: {code, message, details}}` (backend contract), falling back to FastAPI `{detail}`. */
function readBody(body: unknown): {text?: string; code?: string; details?: Record<string, unknown> | null; fields: Record<string, string[]>} {
  const b = (body ?? {}) as {error?: Envelope; detail?: unknown};
  if (b.error && typeof b.error === 'object') {
    const d = b.error.details ?? null;
    return {text: b.error.message, code: b.error.code, details: d, fields: fieldErrorsFromDetail(d?.fields)};
  }
  const detail = b.detail;
  if (detail && !Array.isArray(detail) && typeof detail === 'object') {
    const e = detail as Envelope; // e.g. {code, message}
    return {text: e.message, code: e.code, details: e.details ?? null, fields: {}};
  }
  return {text: typeof detail === 'string' ? detail : undefined, fields: fieldErrorsFromDetail(detail)};
}

/** `Retry-After` is either a number of seconds or an HTTP date. Returns whole seconds (capped at 1 hour). */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | undefined {
  if (!value) {
    return undefined;
  }
  const n = Number(value);
  const secs = Number.isFinite(n) ? n : (Date.parse(value) - now) / 1000;
  return Number.isFinite(secs) && secs >= 0 ? Math.min(Math.ceil(secs), 3600) : undefined;
}

export function errorFromResponse(status: number, body: unknown, retryAfter?: string | null): ApiError {
  const {text, code, details, fields} = readBody(body);
  const o = {status, code, details, retryAfterSeconds: parseRetryAfter(retryAfter)};
  if (status === 422) {
    return new ApiError('validation', text ?? 'Please check the highlighted fields', {...o, fieldErrors: fields});
  }
  if (status === 401) {
    return new ApiError('unauthorized', text ?? 'Your session has expired', o);
  }
  if (status === 403) {
    return new ApiError('forbidden', text ?? 'You do not have access to this', o);
  }
  if (status === 404) {
    return new ApiError('not_found', text ?? 'Not found', o);
  }
  if (status >= 500) {
    return new ApiError('server', text ?? 'The server had a problem. Try again.', o);
  }
  return new ApiError('client', text ?? `Request failed (${status})`, o);
}
