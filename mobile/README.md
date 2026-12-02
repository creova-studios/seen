# SEEN — Mobile (Expo)

Native iOS and Android app for SEEN by CREOVA, built on Expo SDK 58 (React Native 0.88, React 19).

The app is a native React Native product, not a webview shell. It reuses the website's story catalogue, i18n strings, funding listings and service contracts from `../src/app`.

## Run it with Expo Go

```bash
cd mobile
npm install
npx expo start --lan
```

Scan the QR code with the Camera app (iPhone) or the Expo Go app (Android), on the same Wi-Fi. Expo Go must support SDK 58.

## What the native app does

- First-run onboarding: language, the protected S.E.E.N entry and manifesto screens, purpose, interests and account.
- Tabs: For You, Explore, Create, Library and Profile, plus story, reader, creator, funding, account and privacy screens.
- Accounts: device-local by default. Build with Supabase auth by setting `EXPO_PUBLIC_BACKEND=supabase`, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Metro inlines `EXPO_PUBLIC_*`); sessions persist via AsyncStorage and account deletion calls the `delete_my_account` RPC. Without them the app falls back to on-device accounts.
- Safety and privacy: report a story or creator profile, send a private note to a creator, review the notes inbox and unblock readers.
- Audio player with bundled narration and a device-voice fallback.

## Checks

```bash
npm run typecheck   # native TypeScript
npm test            # Jest / React Native tests
npx expo export --platform ios   # proves the iOS bundle builds
```

## Not done yet

- Real-device testing: bundles and tests pass, but the app has not been run end to end on physical iPhone/Android hardware yet.
- Store builds: `eas.json` has the profiles. The fastest beta path is an Expo/EAS internal or preview build (`eas build --profile preview`); App Store/TestFlight needs an Apple Developer account, Play needs a Google Play account.
- Deep links (`seen://story/...`) are not mapped to screens yet.
- Push notifications: the in-app inbox exists, but there are no remote/push notifications yet.
- Deep-link session flows (email confirmation, password reset) are not wired on native; Supabase email confirmation requires the user to confirm on the web, then sign in on the phone.
