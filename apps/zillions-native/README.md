# Zillions native app (Expo, React Native)

The store app for iOS and Android, bundle and package id `ink.zillions.app`. Real native screens (not a web wrapper)
that talk to the site's mobile API, `/api/m/v1` (contract: `src/features/mobile/contract.ts` in the site, tests in
`tests/unit/mobile-contract.test.ts`). It replaces the Capacitor shell in `apps/zillions` for the stores; that shell
stays only until the first Expo build is approved. Same ids, so the store records and links carry over.

| Native part | Where |
|---|---|
| Sign-in by emailed link: the link opens the app (universal links and app links) and is traded for the app's own token | `src/screens/SignIn.tsx`, `App.tsx` |
| Orders, newest first, with the terms pop-up and data checks; one order with status, delivery dates, tracking, totals and share | `src/screens/Orders.tsx`, `Order.tsx` |
| Updates, newest first, unread in bold, urgent in red | `src/screens/Updates.tsx` |
| Zillions Rewards: points, tier, history | `src/screens/Rewards.tsx` |
| Notification choices by topic and channel (locked topics stay on), how often, quiet hours; phone alerts; Face ID or fingerprint unlock; account deletion; sign out | `src/screens/Settings.tsx`, `DeleteAccount.tsx`, `src/push.ts`, `src/session.ts` |
| Token in the Keychain or Keystore only, this device only | `src/session.ts` |
| Phone alerts through Firebase Cloud Messaging on both platforms (the site's `src/lib/push/fcm.ts`) | `src/push.ts` |
| Design kit: Zillions tokens (black, white, Zillions red), press squash, busy and success states, skeletons, staggered rows, reduced motion respected, 44 pt targets, inputs at 16 | `src/theme.ts`, `src/ui.tsx` |

Staff, print shops and investors use the same app: each kind of person signs in on their own page and gets their own
tabs. Designing, the cart, checkout and card payment are native screens. Without a connection the last orders, updates and
rewards stay readable and a bar says so (`src/net.ts`). Phones, tablets, split view and both ways up are laid out by width.

## Build

`npm install` here, then `npx expo prebuild` and `eas build --profile production`. EAS needs the Expo account, the
Firebase files `GoogleService-Info.plist` and `google-services.json` in this folder (never committed) and the store keys:
`docs/handoff/OWNER_STEPS.md`. `npm test` runs the API client tests without installing anything; the root
`npm run test:native` and `scripts/check-all.sh` run them too.

## Every page of the site (REQ-094)

The app has a native screen for every page of the website: `parity.json` maps each site route to a screen file and
`node node_modules/@almash/kit/bin/native-parity-check.mjs zillions` must print `parity check: ok` (no web view, no
website link in place of a screen). Public content pages draw from the site's own words and images through the page
reader (`GET /api/m/v1/screen`, `src/features/mobile/screens.ts`). Shop, quote, cart, checkout, the account, the print
shop and investor portals, the staff portal and Admin are native screens on `/api/m/v1`. Staff sign in through the
site's hub single sign-on and open the app by a one-time code (`/staff/app-link`); `/staff/break-glass` stays on the
site by design. The routes are split into slices (`src/slices/*.ts`), one file per area.

## Seen on iPhone Duo, iPhone, iPad and Android (REQ-037)

A screen takes its room from `useFrame` (`src/frame.ts`: the window less the safe areas, read when it is drawn), never from
the device's name. `Pair` and `Cols` (`src/ui.tsx`) put parts side by side from 720 points with the same views either way, so a
fold keeps what was typed; `StayScroll` (`src/stay.tsx`) keeps the place in the page. `src/frame-size.test.ts` refuses
`Dimensions.get`, `isPad` and questions about which way up the phone is.

On a computer, with made-up people and a throwaway database (`scripts/preview`):

1. `fill.sh` fills the database, `scripts/e2e-server.mjs` runs the site on it, `people.mjs` signs the people in and lists their pages.
2. `npm install --no-save react-dom@19.3.0 react-native-web @expo/metro-runtime`, then `ZIL_TEST_SITE=http://localhost:4600 npx expo export --platform web --output-dir <web>`.
3. `server.mjs --site <site> --web <web>` serves it on port 4600; `look.mjs` opens every page at every size and names what is cut,
   covered, off the edge or too small to tap; `fold.mjs` folds in the middle of typing, scrolling and an open sheet.
   `taps.mjs` presses every control and names the ones that do nothing; it writes, so run it last and on a throwaway database.

On real Simulators and emulators: the workflow `apps-sim` (by hand, no secrets, nothing goes to a store). Its pictures are the
artifacts `web-preview`, `ios-pictures` and `android-pictures`.
