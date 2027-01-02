# The app sells no plan, and the privacy page names who reads a chat (REQ-120, REQ-136)

- In the phone app, Your store names the plan and says where plans are managed. Statements lists charges only, no plan payments. No price, link or payment button, and no payment steps in the app's print shop guide (App Store guideline 3.1.3, Play payments policy). The website is as before.
- `POST /shop/plan` of the mobile API is gone; no released app calls it.
- A number field that asks for a minus number opens a keyboard with a minus.
- The privacy page says that chat and contact messages are read by AI services run by Cloudflare and Anthropic, and covers the phone alert token and app error reports.
- Kit 0.127.1: the app's chat asks before the first words reach an AI; the walks press Allow and send.
- Main held migration number 0231 twice, so a deploy would have skipped `hub_reads`. It is now 0232_hub_reads, unchanged but for its number.
- EAS builds for iPhone use the Xcode 27.1 image.

Migration: 0254_learn_content (the guide text)
Guide: docs/guides/src/print-shop.md, Your store
