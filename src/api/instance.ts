import {createApiClient, createEndpoints} from '@/api';
import {fireUnauthorized, getToken, refreshAccessToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';

export const apiClient = createApiClient({
  getBaseUrl: getApiBaseUrl,
  getToken,
  onUnauthorized: fireUnauthorized,
  refresh: refreshAccessToken,
});

/** App-wide API. */
export const api = createEndpoints(apiClient);
