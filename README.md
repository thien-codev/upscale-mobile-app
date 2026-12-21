# Upscale mobile app

Bare React Native (TypeScript, Hermes, New Architecture) client for the Upscale API.

- Minimum iOS 17.0, Android 14 (API 34)
- Bundle ID / application ID are placeholders (`com.upscaleapp`); final names are tracked in the release-readiness issue.

## Develop

```sh
npm install
npm run lint && npm run typecheck && npm test
npm run ios      # needs Xcode + `bundle exec pod install` in ios/
npm run android  # needs Android SDK / emulator
```

## Configuration

Build-time config comes from `react-native-config`. Copy `.env.example` to `.env.development`, `.env.staging` and `.env.production` (all gitignored) and select one with `ENVFILE`:

```sh
ENVFILE=.env.staging npm run android
npm run check:release-env -- .env.production   # fails unless API_BASE_URL is https
```

- `API_BASE_URL`: iOS simulator `http://localhost:8000`; Android emulator is mapped from `localhost` to `10.0.2.2` automatically; a physical device needs your machine's LAN IP.
- Cleartext HTTP is allowed in Android debug builds only (`android/app/src/debug`). iOS ATS stays strict; localhost development needs `NSAllowsLocalNetworking` (set in Info.plist).
- Release builds throw at startup if `API_BASE_URL` is not https.
- In dev builds `DebugSettingsScreen` lets you change the base URL at runtime (persisted). It is not wired into navigation yet; that comes with the navigation issue.

## API client

`docs/openapi.json` is the Upscale API spec (0.1.0). `npm run api:generate` regenerates `src/api/schema.d.ts` from it. Use `createApiClient` + `createEndpoints` from `src/api`. The spec leaves wallet, estimate, supported-scales and transactions responses untyped, so those are validated with zod in `src/api/schemas.ts`. `/jobs/debug-create` is intentionally not exposed.
