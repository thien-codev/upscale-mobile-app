/* eslint-env jest */
jest.mock('react-native-keychain', () => {
  const store = {};
  return {
    ACCESSIBLE: {AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AccessibleAfterFirstUnlockThisDeviceOnly'},
    setGenericPassword: jest.fn(async (u, p, o) => {
      store[(o && o.service) || ''] = {username: u, password: p};
      return true;
    }),
    getGenericPassword: jest.fn(async o => store[(o && o.service) || ''] || false),
    resetGenericPassword: jest.fn(async o => {
      delete store[(o && o.service) || ''];
      return true;
    }),
    __reset: () => {
      Object.keys(store).forEach(k => delete store[k]);
    },
  };
});
jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  const api = {
    getItem: jest.fn(async k => (data.has(k) ? data.get(k) : null)),
    setItem: jest.fn(async (k, v) => {
      data.set(k, v);
    }),
    removeItem: jest.fn(async k => {
      data.delete(k);
    }),
  };
  return {__esModule: true, default: api, ...api};
});
jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {API_BASE_URL: 'http://localhost:8000', APP_ENV: 'development', STRIPE_PUBLISHABLE_KEY: ''},
}));
// Native Reanimated/Worklets cannot initialise under Jest: minimal stand-in for what the app uses.
jest.mock('react-native-reanimated', () => {
  const {View} = require('react-native');
  return {
    __esModule: true,
    default: {View},
    useSharedValue: v => ({value: v}),
    useAnimatedStyle: fn => fn(),
    useReducedMotion: () => false,
    withRepeat: v => v,
    withTiming: v => v,
    cancelAnimation: () => {},
  };
});
jest.mock('react-native-gesture-handler', () => {
  const {View} = require('react-native');
  return {__esModule: true, GestureHandlerRootView: View, GestureDetector: ({children}) => children, Gesture: {}};
});
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {addEventListener: jest.fn(() => () => {}), fetch: jest.fn(async () => ({isConnected: true}))},
  useNetInfo: () => ({isConnected: true, isInternetReachable: true}),
}));
jest.mock('@react-native-camera-roll/camera-roll', () => ({CameraRoll: {saveAsset: jest.fn()}}));
jest.mock('react-native-blob-util', () => ({
  __esModule: true,
  default: {
    config: jest.fn(),
    wrap: jest.fn(p => p),
    fs: {
      unlink: jest.fn(async () => undefined),
      slice: jest.fn(async () => undefined),
      exists: jest.fn(async () => false),
      isDir: jest.fn(async () => true),
      mkdir: jest.fn(async () => undefined),
      mv: jest.fn(async () => undefined),
      ls: jest.fn(async () => []),
      stat: jest.fn(async () => ({})),
      df: jest.fn(async () => ({free: 10 * 1024 * 1024 * 1024})),
      dirs: {CacheDir: '/cache'},
    },
  },
}));
jest.mock('react-native-share', () => ({__esModule: true, default: {open: jest.fn()}}));
jest.mock('react-native-image-picker', () => ({launchImageLibrary: jest.fn()}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {configure: jest.fn(), hasPlayServices: jest.fn(async () => true), signIn: jest.fn()},
}));
jest.mock('@invertase/react-native-apple-authentication', () => ({
  appleAuth: {
    isSupported: true,
    performRequest: jest.fn(),
    Operation: {LOGIN: 0},
    Scope: {EMAIL: 0, FULL_NAME: 1},
    Error: {CANCELED: '1001'},
  },
}));
