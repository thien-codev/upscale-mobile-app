// In-memory token shared by the API client and the session store (no import cycle).
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const getToken = () => token;
export const setToken = (t: string | null) => {
  token = t;
};
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};
export const fireUnauthorized = () => onUnauthorized?.();
let refresh: (() => Promise<string | null>) | null = null;
export const setRefreshHandler = (fn: (() => Promise<string | null>) | null) => {
  refresh = fn;
};
export const refreshAccessToken = async () => (refresh ? refresh() : null);
