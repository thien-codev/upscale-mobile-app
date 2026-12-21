import {createApiClient, createEndpoints} from '@/api';
import {fireUnauthorized, getToken} from '@/auth/tokenState';
import {getApiBaseUrl} from '@/config/env';

export const apiClient = createApiClient({
  getBaseUrl: getApiBaseUrl,
  getToken,
  onUnauthorized: fireUnauthorized,
});

/** App-wide API. */
export const api = createEndpoints(apiClient);
