# Security and accessibility decisions

Decisions recorded for issues #38 and #41. Change them here when they change.

## Security
- **Transport:** release builds require an `https://` API base URL (`scripts/check-release-env.js` and the runtime check in `src/config/baseUrl.ts`). Cleartext is allowed only by the debug manifest (`android/app/src/debug/AndroidManifest.xml`).
- **Certificate pinning: not used.** Pinning breaks on every server certificate rotation and needs an app release to fix; the API is behind a normal CA-issued certificate and tokens are short-lived (15 min access, rotating refresh). Revisit if the threat model changes.
- **Secrets in the bundle:** none. The only key shipped is the Stripe publishable key (and only if Stripe is ever used in-app; today checkout is a hosted page). `.env*` is gitignored.
- **Tokens:** access and refresh tokens live in the Keychain / Keystore (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), never in AsyncStorage. The app does not log requests or tokens (there is no request logging); if logging is added, redact the `Authorization` header and refresh tokens.
- **Cached result files** are tracked and deleted on sign-out and when a job (or all jobs) is deleted (`purgeDownloads`).
- **App-switcher privacy:** result images are *not* hidden in the app switcher. Results are the user's own photos shown on their own device, and hiding them would hurt more than help; revisit if a customer asks.
- **Jailbreak / root detection:** out of scope unless requested.

## Accessibility
- **Contrast:** all text pairs are checked at 4.5:1 in `__tests__/quality.test.tsx`. Light text on the design's `#5980a6` is only 3.7:1, so filled controls (primary buttons, selected segment, compare tag) use `primaryDark` (`#416180`, 5.8:1). This is a deliberate deviation from the design; the design's 55% grey tab labels were already replaced by `inkSubtle`.
- **Font scaling:** text follows the system setting and is capped at 200% (`maxFontSizeMultiplier={2}`); controls use `minHeight`, not fixed heights.
- **Reduce Motion:** the indeterminate progress bar stops sliding when the system setting is on.
- **Dark mode: not supported** (the design is light only). The app is pinned to light on both platforms (`UIUserInterfaceStyle=Light`, `Theme.AppCompat.Light`) so system dark mode never produces a half-dark UI. Needs a dark design before it can be enabled.
- **Back navigation:** Android predictive back is enabled (`enableOnBackInvokedCallback`); iOS swipe-back works on stack screens (Processing disables it on purpose so a running job is not left by accident).
