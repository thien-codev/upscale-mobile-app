import {setToken, getToken, fireUnauthorized} from '../src/auth/tokenState';
import {saveToken, loadToken, saveRefreshToken, loadRefreshToken} from '../src/auth/tokenStorage';

import {api} from '../src/api/instance';
import {ApiError} from '../src/api';
import {useSession, whenSessionValidated} from '../src/state/session';

jest.mock('../src/api/instance', () => ({
  api: {me: jest.fn(), logout: jest.fn(), refresh: jest.fn()},
  apiClient: {resetUnauthorized: jest.fn()},
}));

const user = {id: '1', email: 'a@b.co', username: null, created_at: '2026-01-01T00:00:00Z'};

beforeEach(() => {
  jest.clearAllMocks();
  setToken(null);
  useSession.setState({status: 'loading', user: null, sessionExpired: false});
});

test('bootstrap without a stored token continues as guest', async () => {
  await useSession.getState().bootstrap();
  expect(useSession.getState().status).toBe('guest');
  expect(api.me).not.toHaveBeenCalled();
});

test('bootstrap validates a stored token with /me', async () => {
  await saveToken('tok', 3600);
  (api.me as jest.Mock).mockResolvedValue(user);
  await useSession.getState().bootstrap();
  // The app is usable at once; /me fills in the profile afterwards.
  expect(useSession.getState().status).toBe('authed');
  expect(getToken()).toBe('tok');
  await whenSessionValidated();
  expect(useSession.getState().user).toEqual(user);
});

test('startup does not wait for /me', async () => {
  await saveToken('tok', 3600);
  (api.me as jest.Mock).mockReturnValue(new Promise(() => undefined)); // never answers
  await useSession.getState().bootstrap();
  expect(useSession.getState().status).toBe('authed');
});

test('an unreachable server keeps the saved session', async () => {
  await saveToken('tok', 3600);
  (api.me as jest.Mock).mockRejectedValue(new ApiError('network', 'offline'));
  await useSession.getState().bootstrap();
  await whenSessionValidated();
  expect(useSession.getState().status).toBe('authed');
  expect(await loadToken()).toBe('tok');
});

test('a rejected token (401) clears the stored token and continues as guest', async () => {
  await saveToken('tok', 3600);
  (api.me as jest.Mock).mockRejectedValue(new ApiError('unauthorized', 'no', {status: 401}));
  await useSession.getState().bootstrap();
  await whenSessionValidated();
  expect(useSession.getState().status).toBe('guest');
  expect(await loadToken()).toBeNull();
});

test('sign out clears state even if the server call fails', async () => {
  (api.me as jest.Mock).mockResolvedValue(user);
  await useSession.getState().signIn({access_token: 'tok', expires_in: 60, token_type: 'bearer'});
  (api.logout as jest.Mock).mockRejectedValue(new Error('offline'));
  await useSession.getState().signOut();
  expect(useSession.getState().status).toBe('guest');
  expect(getToken()).toBeNull();
  expect(await loadToken()).toBeNull();
});

test('a 401 ends the session once and flags it expired', async () => {
  (api.me as jest.Mock).mockResolvedValue(user);
  await useSession.getState().signIn({access_token: 'tok', expires_in: 60, token_type: 'bearer'});
  fireUnauthorized();
  await new Promise<void>(r => setImmediate(() => r()));
  expect(useSession.getState().status).toBe('guest');
  expect(useSession.getState().sessionExpired).toBe(true);
});

test('bootstrap with an expired access token refreshes and rotates the refresh token', async () => {
  await saveRefreshToken('r1', 3600);
  (api.refresh as jest.Mock).mockResolvedValue({access_token: 'new', expires_in: 900, refresh_token: 'r2', refresh_expires_in: 3600});
  (api.me as jest.Mock).mockResolvedValue(user);
  await useSession.getState().bootstrap();
  await whenSessionValidated();
  expect(api.refresh).toHaveBeenCalledWith('r1');
  expect(useSession.getState().status).toBe('authed');
  expect(await loadToken()).toBe('new');
  expect(await loadRefreshToken()).toBe('r2');
});

test('sign-out clears both tokens', async () => {
  await saveToken('tok', 3600);
  await saveRefreshToken('r1', 3600);
  (api.logout as jest.Mock).mockResolvedValue(undefined);
  await useSession.getState().signOut();
  expect(api.logout).toHaveBeenCalledWith('r1');
  expect(await loadRefreshToken()).toBeNull();
});
