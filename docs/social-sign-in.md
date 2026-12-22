# Google and Apple sign-in setup

The buttons appear on the sign-in screen only when **both** sides are ready:

| | Backend (`GET /app/config` → `features`) | App (`.env.*`) |
|---|---|---|
| Google | `google_sign_in: true` (backend `GOOGLE_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID`) | `GOOGLE_WEB_CLIENT_ID` (and `GOOGLE_IOS_CLIENT_ID` on iOS) |
| Apple (iOS only) | `apple_sign_in: true` (backend `APPLE_CLIENT_IDS` = the app's bundle id) | nothing |

On iOS, Google is shown only together with Apple (App Store rule 4.8).

## One-time native setup (needs your Google and Apple developer accounts)
1. **Google, both platforms:** create OAuth clients in Google Cloud: a *Web* client (its ID goes in `GOOGLE_WEB_CLIENT_ID`), an *iOS* client (bundle id) and an *Android* client (package `com.upscaleapp` plus the SHA-1 of the signing key, debug and release). Give the backend the same IDs.
2. **Google, iOS:** add the iOS client's *reversed* ID as a URL scheme (Xcode > target > Info > URL Types, or `CFBundleURLTypes` in `Info.plist`).
3. **Apple:** the *Sign in with Apple* entitlement (`ios/UpscaleApp/UpscaleApp.entitlements`) is already in the project. You still need to: set a real bundle identifier (it is still the template's `org.reactjs.native.example.UpscaleApp`), pick your Team for signing, enable *Sign in with Apple* for that App ID in the Apple developer portal, and give the backend that bundle id as `APPLE_CLIENT_IDS`.
4. Run `cd ios && bundle exec pod install` after pulling.

Cancelling either sheet is not an error. The tokens go to `POST /auth/google/token` and `POST /auth/apple`, which verify them against Google's and Apple's keys.
