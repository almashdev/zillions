# Zillions store listing

The text lives in `apps/zillions/store` (one file a field, in the layout the stores' upload tools use) and is checked against each store's limits on every push (`node apps/zillions/scripts/check-app.mjs`). It was written for Zillions; nothing is copied from another brand.

| Field | App Store (`apps/zillions/store/ios/en-CA`) | Google Play (`apps/zillions/store/android/en-CA`) |
|---|---|---|
| Name | `name.txt`: Zillions (30 max) | `title.txt`: Zillions: custom merch (30 max) |
| Subtitle or short description | `subtitle.txt`: Custom merch, printed for you (30 max) | `short_description.txt` (80 max) |
| Description | `description.txt` (4000 max) | `full_description.txt` (4000 max) |
| Keywords | `keywords.txt` (100 max, no spaces after commas) | none |
| Promotional text | `promotional_text.txt` (170 max) | none |
| What is new | `release_notes.txt` | `changelogs/1.txt` (500 max) |
| Links | `support_url.txt`, `marketing_url.txt`, `privacy_url.txt` | set in the console: the same three pages |
| Graphics | Icon from `assets/icon-only.png` | `play-icon-512.png`, `feature-graphic.png` |

Category: Shopping (primary), Business (secondary). Age rating: 4+ on the App Store, Everyone on Google Play. Price: free. Countries: Canada.

## One app for every role

One app, **Zillions**, on both stores. A signed-in customer lands on their orders; staff land on the staff portal after the hub sign-in; suppliers join with their own portal in a later release. The listing speaks to customers only.

## Native value (Apple guideline 4.2 and 4.3)

The app is not a bare web view: alerts through the phone's notification service with topics the customer chooses (orders, proofs, quotes, account); the phone's camera for artwork photos in the design editor; Face ID, Touch ID or fingerprint unlock; universal links and app links from emails and texts; the share sheet on product pages; haptics; a bundled offline screen. Other Almash apps publish from the same developer account, so the review notes say what Zillions is and how it differs: a custom merch printer with its own catalogue, design editor, proofs and brand.

## Privacy answers (both stores)

| Data | Collected | Why |
|---|---|---|
| Name, email, phone | Yes, linked to the person | Account, orders, proofs, support |
| Shipping address | Yes | Delivering the order |
| Photos and artwork | Yes | The designs the person uploads for printing |
| Payment details | Handled by Stripe | Zillions stores no card numbers |
| Device token | Yes | Alerts the person turned on |
| Usage data | Yes, not linked to identity | First-party page counts; no third-party trackers, no advertising id |

Tracking across other companies' apps and sites: none. Account deletion: in the app, Your orders, All updates and phone alerts, Delete my account (Support removes it within 30 days).

## Screenshots (to capture from the live site inside the app frame)

Sizes: iPhone 6.9 inch (1320 x 2868), iPad 13 inch only if the iPad build is offered, Android phone (1080 x 1920 or taller). Five screens, each with a short caption:

1. The catalogue with shirts, hoodies and hats. Caption: "Pick your product."
2. The design editor with a logo placed. Caption: "Add your design and see the price."
3. A proof waiting with Approve. Caption: "Approve your proof from your phone."
4. An order with tracking. Caption: "Follow every order to your door."
5. Alerts and app lock. Caption: "Alerts and face unlock, on your phone."

## Review notes (paste into both stores)

> Zillions prints custom merch (shirts, hoodies, hats, mugs) for people, teams and businesses in Canada. Customers design, order and pay on the site through Stripe, approve a proof, and track the order. The goods are physical, so in-app purchase does not apply.
>
> Native features to try: alerts (Your orders, All updates and phone alerts, Alerts on this phone, Turn alerts on, Send a test alert); the camera when uploading artwork in the design editor; face or fingerprint unlock (App lock on the same page); the share sheet on any product page; account deletion (Delete my account on the same page).
>
> A demo account is in the sign-in fields below.

Before submitting: create the demo account on the live site with one sample order waiting for proof approval, and put its password in the stores' sign-in fields, never in this file. Export compliance (App Store): the app uses only standard HTTPS, so the exemption applies (the build sets `ITSAppUsesNonExemptEncryption` to false).
