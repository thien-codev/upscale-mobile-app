import {ApiError, errorFromResponse} from './errors';

export type AuthMode = 'required' | 'optional' | 'none';

export type RequestOptions = {
  query?: Record<string, string | number | boolean | undefined>;
  json?: unknown;
  /** application/x-www-form-urlencoded body */
  form?: Record<string, string | number | boolean | undefined>;
  /** multipart/form-data body */
  multipart?: FormData;
  /** Extra request headers (for example `X-Job-Token` for guest jobs). */
  headers?: Record<string, string>;
  /** `required` sends the token (and fails fast without one); `optional` sends it when present. */
  auth?: AuthMode;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type ApiClientConfig = {
  getBaseUrl: () => string;
  getToken: () => string | null | Promise<string | null>;
  /** Called at most once per burst of 401s on authenticated requests. */
  onUnauthorized?: () => void;
  /**
   * Exchanges the refresh token for a new access token (and stores it so `getToken` returns it).
   * Returns the new token, or null when the session cannot be refreshed. Calls are shared.
   */
  refresh?: () => Promise<string | null>;
  /** Reports whether the server is answering (false on a 5xx) after each response. */
  onServerStatus?: (down: boolean, status?: number) => void;
  defaultTimeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient(config: ApiClientConfig) {
  const doFetch = config.fetchImpl ?? fetch;
  const defaultTimeout = config.defaultTimeoutMs ?? 30000;
  let unauthorizedFired = false;
  let refreshing: Promise<string | null> | null = null;

  function refreshOnce(): Promise<string | null> {
    refreshing ??= config.refresh!().catch(() => null).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function request<T = unknown>(
    method: string,
    path: string,
    opts: RequestOptions = {},
    retried = false,
  ): Promise<T> {
    const auth = opts.auth ?? 'none';
    const token = auth === 'none' ? null : await config.getToken();
    if (auth === 'required' && !token) {
      throw new ApiError('unauthorized', 'Please sign in to continue', {status: 401});
    }

    const url = new URL(config.getBaseUrl() + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined) {
        url.searchParams.set(k, String(v));
      }
    }

    const headers: Record<string, string> = {Accept: 'application/json', ...opts.headers};
    let body: string | FormData | undefined;
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.json);
    } else if (opts.form) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(opts.form)) {
        if (v !== undefined) {
          p.set(k, String(v));
        }
      }
      body = p.toString();
    } else if (opts.multipart) {
      body = opts.multipart; // fetch sets the multipart boundary itself
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, opts.timeoutMs ?? defaultTimeout);
    const onExternalAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) {
        controller.abort();
      } else {
        opts.signal.addEventListener('abort', onExternalAbort);
      }
    }

    let res: Response;
    try {
      if (controller.signal.aborted) {
        throw new Error('aborted before send');
      }
      res = await doFetch(url.toString(), {method, headers, body, signal: controller.signal});
    } catch {
      if (timedOut) {
        throw new ApiError('timeout', 'The request timed out');
      }
      if (controller.signal.aborted) {
        throw new ApiError('aborted', 'Request cancelled');
      }
      throw new ApiError('network', 'Network error. Check your connection.');
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onExternalAbort);
    }

    config.onServerStatus?.(res.status >= 500, res.status);
    if (res.status === 204) {
      return undefined as T;
    }
    let data: unknown = null;
    const text = await res.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!res.ok) {
      const err = errorFromResponse(res.status, data, res.headers?.get?.('retry-after'));
      if (err.kind === 'unauthorized' && token && !retried && config.refresh) {
        // Access tokens are short-lived: refresh once and replay the request.
        if (await refreshOnce()) {
          return request<T>(method, path, opts, true);
        }
      }
      if (err.kind === 'unauthorized' && token && !unauthorizedFired) {
        unauthorizedFired = true;
        config.onUnauthorized?.();
      }
      throw err;
    }
    return data as T;
  }

  return {
    request,
    /** Call after a successful sign-in so a later 401 can fire `onUnauthorized` again. */
    resetUnauthorized() {
      unauthorizedFired = false;
    },
  };
}
