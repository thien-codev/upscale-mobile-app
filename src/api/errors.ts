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
  /** For 422: field name (last element of `loc`) to messages. */
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    kind: ApiErrorKind,
    message: string,
    opts: {status?: number; fieldErrors?: Record<string, string[]>} = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = opts.status;
    this.fieldErrors = opts.fieldErrors ?? {};
  }
}

type ValidationDetail = {loc?: (string | number)[]; msg?: string};

export function fieldErrorsFromDetail(detail: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!Array.isArray(detail)) {
    return out;
  }
  for (const d of detail as ValidationDetail[]) {
    const loc = d.loc ?? [];
    const field = String(loc[loc.length - 1] ?? '_');
    (out[field] ??= []).push(d.msg ?? 'Invalid value');
  }
  return out;
}

/** FastAPI errors are `{detail: string}` or `{detail: ValidationError[]}`. */
export function errorFromResponse(status: number, body: unknown): ApiError {
  const detail = (body as {detail?: unknown} | null)?.detail;
  const text = typeof detail === 'string' ? detail : undefined;
  if (status === 422) {
    return new ApiError('validation', text ?? 'Please check the highlighted fields', {
      status,
      fieldErrors: fieldErrorsFromDetail(detail),
    });
  }
  if (status === 401) {
    return new ApiError('unauthorized', text ?? 'Your session has expired', {status});
  }
  if (status === 403) {
    return new ApiError('forbidden', text ?? 'You do not have access to this', {status});
  }
  if (status === 404) {
    return new ApiError('not_found', text ?? 'Not found', {status});
  }
  if (status >= 500) {
    return new ApiError('server', text ?? 'The server had a problem. Try again.', {status});
  }
  return new ApiError('client', text ?? `Request failed (${status})`, {status});
}
