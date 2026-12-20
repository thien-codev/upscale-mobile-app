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
