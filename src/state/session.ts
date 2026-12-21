import {create} from 'zustand';
import {api, apiClient} from '@/api/instance';
import {ApiError, type TokenResponse, type UserResponse} from '@/api';
import {setRefreshHandler} from '@/auth/tokenState';
import {setToken, setUnauthorizedHandler} from '@/auth/tokenState';
import {
  clearRefreshToken,
  clearToken,
  loadRefreshToken,
  loadToken,
  saveRefreshToken,
  saveToken,
} from '@/auth/tokenStorage';

type Status = 'loading' | 'guest' | 'authed';

type SessionState = {
  status: Status;
  user: UserResponse | null;
  /** Set when the session ended because the token expired or was rejected. */
  sessionExpired: boolean;
  bootstrap: () => Promise<void>;
  signIn: (t: TokenResponse) => Promise<void>;
  signOut: () => Promise<void>;
  clearExpiredNotice: () => void;
};

/** Resolves when the background `/auth/me` check started by `bootstrap` has finished (used by tests). */
let validation: Promise<void> = Promise.resolve();
export const whenSessionValidated = () => validation;

/** Hooks other modules can register to drop cached user data on sign-out. */
const onSignedOut: (() => void)[] = [];
export const registerSignOutCleanup = (fn: () => void) => onSignedOut.push(fn);

export const useSession = create<SessionState>(set => ({
  status: 'loading',
  user: null,
  sessionExpired: false,

  async bootstrap() {
    let token = await loadToken();
    if (!token) {
      token = await refreshSession(); // expired access token, still-valid refresh token
    }
    if (!token) {
      set({status: 'guest', user: null});
      return;
    }
    // Do not wait for the network: show the app as signed in at once and confirm in the background.
    // An unreachable server keeps the saved session; only a definitive 401 ends it.
    setToken(token);
    set({status: 'authed', user: null});
    validation = api
      .me()
      .then(user => {
        if (useSession.getState().status === 'authed') {
          set({user});
        }
      })
      .catch(async e => {
        if (e instanceof ApiError && e.kind === 'unauthorized' && useSession.getState().status === 'authed') {
          await endSession(set, true);
        }
      });
  },

  async signIn(t) {
    await persistTokens(t);
    setToken(t.access_token);
    apiClient.resetUnauthorized();
    const user = await api.me();
    set({status: 'authed', user, sessionExpired: false});
  },

  async signOut() {
    // The server logout is stateless; failure must not block local sign-out.
    await api.logout(await loadRefreshToken()).catch(() => undefined);
    await endSession(set);
  },

  clearExpiredNotice: () => set({sessionExpired: false}),
}));

async function endSession(set: (s: Partial<SessionState>) => void, expired = false) {
  setToken(null);
  await clearToken();
  await clearRefreshToken();
  onSignedOut.forEach(fn => fn());
  set({status: 'guest', user: null, sessionExpired: expired});
}

async function persistTokens(t: TokenResponse) {
  await saveToken(t.access_token, t.expires_in);
  if (t.refresh_token) {
    await saveRefreshToken(t.refresh_token, t.refresh_expires_in);
  }
}

/** Trades the stored refresh token for a new pair. Returns the new access token or null. */
async function refreshSession(): Promise<string | null> {
  const refresh = await loadRefreshToken();
  if (!refresh) {
    return null;
  }
  try {
    const t = await api.refresh(refresh);
    await persistTokens(t);
    setToken(t.access_token);
    return t.access_token;
  } catch {
    return null;
  }
}
setRefreshHandler(refreshSession);

// When a 401 cannot be refreshed, the session ends once.
setUnauthorizedHandler(() => {
  if (useSession.getState().status === 'authed') {
    endSession(useSession.setState, true);
  }
});
