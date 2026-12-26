# The app: pages without a signal, voice for long forms, and a tick (REQ-112)

Built 2026-12-26. Migrations 0156 (a print shop no longer gets our cost of the blanks) and 0157 (guides and academy). Kit 0.91.2.

- The site's pages, and a customer's orders and updates or a print shop's jobs, open without a signal once they were opened before. The line on top says when they were loaded, and they load again by themselves when the signal is back.
- The copies are now sealed with a key in the phone's Keychain or Keystore, last seven days, and go on sign-out, when another person signs in and when the site ends the sign-in. The unsealed copies of the app before this one are deleted.
- A copy leaves out what is still to pay, private links, updates with an amount or a code in them, what a shop is paid and the address a job ships to. Staff pages, payouts, rewards, the profile and investor pages are not kept.
- "Speak instead of typing" stands under every long box, and "Fill by voice" on the quote, contact, job application, partner and print shop forms and on staff forms with four or more fields. For signed-in people. The recording goes through our server to Cloudflare, becomes words and is not kept. The privacy policy says so.
- A finished save shows a tick beside its words.

Checked: app and site tests, and the screens tried at phone size with and without a signal. Not checked: the microphone and the sealed files on a real phone.

Guide: customer, print shop and staff guides say it.
What's new: yes, for staff.
