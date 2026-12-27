# Security & Minor Privacy Architecture

- **Authentication**: Every protected `/api/*` route verifies Firebase ID tokens cryptographically on the server using `firebase-admin/auth`.
- **Authorization (RBAC)**: Roles (`student`, `parent`, `admin`, `super_admin`) are stored in PostgreSQL and enforced server-side. Users cannot self-elevate to `admin` or `super_admin`.
- **Minor Privacy**:
  - Public leaderboard masks student names to `FirstName L.` and hides email, phone, and school fields.
  - Parent dashboard only returns data for children linked via a verified single-use invite code (`parent_links.status = 'verified'`).
  - Parents can submit export or deletion requests.
- **AI Safety & Quotas**:
  - Daily AI and test quotas are enforced server-side before invoking Gemini.
  - Prompts use strict educational, grade-aware system instructions with minor-safety guardrails.
  - `GEMINI_API_KEY` stays strictly server-side.
- **Payment Integrity**:
  - Client checkout endpoints only create `pending` orders.
  - Subscriptions activate only inside Payme Basic-Auth or Click MD5 verified server webhooks.
- **Telegram Mini App**: `initData` payloads are validated via HMAC-SHA256 using `TELEGRAM_BOT_TOKEN` and timing-safe comparison.
- **Data Localization**: Before commercial launch in Uzbekistan, review personal data localization and minor consent requirements with qualified legal counsel.
