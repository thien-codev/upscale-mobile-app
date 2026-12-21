import {create} from 'zustand';
import {api, apiClient} from '@/api/instance';
import type {TokenResponse, UserResponse} from '@/api';
import {setToken, setUnauthorizedHandler} from '@/auth/tokenState';
import {clearToken, loadToken, saveToken} from '@/auth/tokenStorage';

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

/** Hooks other modules can register to drop cached user data on sign-out. */
const onSignedOut: (() => void)[] = [];
export const registerSignOutCleanup = (fn: () => void) => onSignedOut.push(fn);

export const useSession = create<SessionState>(set => ({
  status: 'loading',
  user: null,
  sessionExpired: false,

  async bootstrap() {
    const token = await loadToken();
    if (!token) {
      set({status: 'guest', user: null});
      return;
    }
    setToken(token);
    try {
      const user = await api.me();
      set({status: 'authed', user});
    } catch {
      // Invalid or unreachable: continue as guest. A 401 already cleared state via the handler.
      setToken(null);
      await clearToken();
      set({status: 'guest', user: null});
    }
  },

  async signIn(t) {
    await saveToken(t.access_token, t.expires_in);
    setToken(t.access_token);
    apiClient.resetUnauthorized();
    const user = await api.me();
    set({status: 'authed', user, sessionExpired: false});
  },

  async signOut() {
    // The server logout is stateless; failure must not block local sign-out.
    await api.logout().catch(() => undefined);
    await endSession(set);
  },

  clearExpiredNotice: () => set({sessionExpired: false}),
}));

async function endSession(set: (s: Partial<SessionState>) => void, expired = false) {
  setToken(null);
  await clearToken();
  onSignedOut.forEach(fn => fn());
  set({status: 'guest', user: null, sessionExpired: expired});
}

// A rejected token (401) ends the session once; no refresh endpoint exists.
setUnauthorizedHandler(() => {
  if (useSession.getState().status === 'authed') {
    endSession(useSession.setState, true);
  }
});
