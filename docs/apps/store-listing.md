# Zillions store listing

Everything the two stores ask for is in `apps/zillions-native/store`, checked against each store's limits by `node node_modules/@almash/kit/bin/native-store-check.mjs`.

| Field | App Store (`store/ios`) | Google Play (`store/android`) |
|---|---|---|
| Name | `en-CA/name.txt` (30) | `en-CA/title.txt` (30) |
| Short line | `en-CA/subtitle.txt` (30) | `en-CA/short_description.txt` (80) |
| Description | `en-CA/description.txt` (4000) | `en-CA/full_description.txt` (4000) |
| Search words | `en-CA/keywords.txt` (100, no space after a comma) | none |
| Promotional text | `en-CA/promotional_text.txt` (170) | none |
| What is new | `en-CA/release_notes.txt` (4000) | `en-CA/changelogs/1.txt` (500) |
| Links | `support_url.txt`, `marketing_url.txt`, `privacy_url.txt` | the same three pages, set in the console |
| Graphics | `app-icon-1024.png` | `play-icon-512.png`, `feature-graphic.png` (1024 x 500) |
| Screenshots | `store/screenshots/iphone-6.9` (1320 x 2868), `store/screenshots/ipad-13` (2064 x 2752), `store/screenshots/iphone-duo-outer` (1398 x 2034), `store/screenshots/iphone-duo-inner` (2853 x 2007, open and wide) | `store/screenshots/android-phone` (1080 x 1920), `store/screenshots/android-tablet` (1600 x 2560) |

Privacy, age, category and ads answers: `store/privacy_answers.txt`. Notes for the review team: `store/review_notes.txt`. Captions: `store/screenshots.json`.

The screenshots show the app's own screens with test data, drawn at each store's exact size from the app's code. The status bar is drawn (9:41). They may be taken again on a phone from the first test build. Each picture is framed with its caption in the brand red by the kit frame tool; the captions are in `store/screenshots.json`.

## One decision before review

Customers sign in by an emailed link, so there is no password to give the review team. Everything a visitor needs (catalogue, design, price, cart, checkout, quote) works without signing in. For the signed-in part, give the team one of these in the stores' sign-in fields: an email box made for the review, with its address and password, or a short screen recording of the account pages. A fixed code that skips the email is not built, because it would let anyone who learns it sign in.

## Search words

The App Store weighs the name most, then the subtitle, then the keywords. People who want this search for custom T-shirts first, then hoodies, hats, merch and printing: so the name carries "Custom T-Shirts", the subtitle the other garments and "merch printing", and the keywords only words in neither. This is judgement, not measured search volume; check App Store Connect's analytics after launch.
