# DIEUDONNE Global Social Media Super App — Architecture & Launch Guide

## 1. Platform Overview
**DIEUDONNE** is a full-stack, mobile-first Progressive Web App (PWA) unifying long-form Video, vertical Shorts, Social Networking, Live Streaming, real-time Chat (including voice notes), an Advertising System, Creator Studio & Monetization, and a founder-controlled Super Admin Dashboard under one Firebase account system.

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide Icons, `vite-plugin-pwa`
- **Backend:** Express (`server.ts`) with Vite middleware in dev and static `dist/` serving in production
- **Auth & Data:** Firebase Authentication (Email/Password, Google Sign-In, Phone OTP with reCAPTCHA), Cloud Firestore, Firebase Storage, guarded Firebase App Check
- **AI:** Server-side `@google/genai` (`gemini-helium`, `store: false`) for multilingual assistant chat and live-catalog recommendations

## 2. Phases Completed
- **Phase 1 — Unified Auth & Core Shell:** Single account system, Email/Password, Google Sign-In, Phone OTP, Forgot Password, Theme toggle, animated Splash Screen (`SplashScreen.tsx`), PWA install/offline support.
- **Phase 2 — Core Social Media Platforms:**
  - **DIEUDONNE Video** (`VideoSection.tsx`): upload, streaming, categories, unique daily view tracking, likes, comments, subscriptions, verified badges, reports, AI Picks.
  - **DIEUDONNE Shorts** (`ShortsSection.tsx`): vertical scroll feed, likes, comments, follows, shares.
  - **DIEUDONNE Social** (`SocialSection.tsx`): 24h Stories bar, multi-reaction posts, friends, followers, audience defaults, sponsored post placements.
  - **DIEUDONNE Live** (`LiveSection.tsx`): camera preview broadcasting metadata and real-time room chat.
  - **DIEUDONNE Chat** (`ChatSection.tsx`): private DMs, group chats, image/video/audio voice notes (`MediaRecorder`), online status honoring user privacy preferences.
- **Phase 3 — Creator Studio & Transparent Monetization:** Eligibility checklist, deterministic server-side scoring (`/api/monetization/evaluate`) with repeat-view / engagement-ratio / velocity fraud flags and SHA-256 checksum, applications, wallets, itemized earning ledgers (explicit `TEST DATA` labels), payouts, transparent ad-revenue-share policy, and monetization appeals.
- **Phase 4 — Advertising System:** Advertiser campaign manager (`AdsSection.tsx`), budget/CPM/CPC tracking, real impression & click counters, analytics chart, clearly labeled `Sponsored` cards in Social and Video feeds, and Super Admin ad moderation & revenue settlement.
- **Phase 5 — Owner-Only Super Admin Governance:** RBAC (`egideemanuel@gmail.com` bootstrap owner + `/roles/{uid}`), user verification/suspension, monetization config & approvals, payouts, reports, ads moderation, monetization appeals, user support tickets, and immutable `/adminLogs`.
- **Phase 6 — Global Languages, Accessibility & Privacy:** Expandable `LANGUAGE_REGISTRY` supporting English, Kinyarwanda, French, Swahili, Arabic (`dir="rtl"`), Spanish, Portuguese, and Chinese; `AccessibilityContext` (font scaling, reduced motion, high contrast); user blocking (`/users/{uid}/blocked/{blockedUid}`); online status & default post visibility controls; two-step account deletion.
- **Phase 7 — Hardening & App Check:** Guarded `initializeAppCheck` (activates automatically when `recaptchaSiteKey` or `VITE_RECAPTCHA_SITE_KEY` is configured), IAM-free server ID-token verification (`firebase-admin/auth`), ESLint-verified Firestore rules (`npx eslint firestore.rules`).

## 3. Firestore Collections
| Collection | Access Model | Purpose |
|---|---|---|
| `/users/{uid}` | Public read, owner safe-field update, Super Admin flags | Public creator profiles (no PII) |
| `/users/{uid}/private/info` | Owner only | Email, phone number, unread counter |
| `/users/{uid}/blocked/{blockedUid}` | Owner only | User block list |
| `/users/{uid}/subscriptions`, `/following`, `/friends`, `/notifications` | Owner / pair scoped | Social graph & notifications |
| `/roles/{uid}` | Owner read / Super Admin manage | RBAC role assignments |
| `/videos`, `/shorts`, `/posts`, `/stories`, `/liveStreams` | Public read, verified create, owner/mod delete | Core content + subcollections |
| `/conversations/{id}` + `/members` + `/messages` | **Members only (admins strictly excluded)** | Private DMs, groups, media & voice notes |
| `/platformConfig/monetization` | Signed-in read, Super Admin write | Configurable monetization rules |
| `/monetizationApplications/{uid}` | Owner + Super Admin | Creator monetization applications |
| `/monetizationAppeals/{appealId}` | Owner + Super Admin | Appeals for rejections/holds |
| `/creatorWallets/{uid}` & `/earningLedgers/{id}` | Owner read, Super Admin write | Balances & itemized ledgers |
| `/payoutRequests/{id}` | Owner create/read, Super Admin process | Withdrawal workflow |
| `/videoViews/{id}` | Verified create (deterministic daily ID) | Unique daily view fraud guard |
| `/adCampaigns/{id}` | Active public read, advertiser + Super Admin | Sponsored posts & video ads |
| `/supportTickets/{id}` | Owner + Moderator/Super Admin | User support & resolution |
| `/reports/{id}` | Reporter + Moderator/Super Admin | Content & fraud reports |
| `/adminLogs/{id}` | Moderator create, Super Admin read, immutable | Audit trail |

## 4. Security & Privacy Guarantees
- **No passwords in Firestore:** Authentication is delegated strictly to Firebase Auth.
- **No admin access to private messages:** `/conversations/**` checks only `isConversationMember(conversationId)` / `request.auth.uid in existing().memberIds`.
- **No fabricated financial data:** Wallets start at zero; test ledger entries and test ad campaigns carry explicit `TEST DATA` badges.
- **Server-side secrets:** `GEMINI_API_KEY` stays strictly in server `process.env` (`server.ts`).

## 5. Server API Endpoints (`server.ts`)
- `GET /api/health` — Returns service health and whether AI is configured.
- `POST /api/ai/chat` — Auth-required, rate-limited multilingual assistant (`gemini-helium`, `store: false`).
- `POST /api/ai/recommendations` — Auth-required, rate-limited live-catalog ranker (`gemini-helium`, `store: false`).
- `POST /api/monetization/evaluate` — Auth-required, rate-limited deterministic eligibility & invalid-traffic calculator with SHA-256 checksum.

## 6. Production Launch Checklist
1. **Firebase Console — Auth:** Enable Email/Password, Google Sign-In, and Phone Authentication (plus authorized domains).
2. **Firebase Console — Storage:** Enable Firebase Storage and apply authenticated write/size/MIME rules for `/videos`, `/shorts`, `/posts`, `/chat` (including `audio/*`), and `/avatars`.
3. **Firebase Console — App Check:** Register a reCAPTCHA Enterprise site key, set `recaptchaSiteKey` in `firebase-applet-config.json` (or `VITE_RECAPTCHA_SITE_KEY`), and enforce App Check once verified.
4. **Firestore Rules Review:** Review and stress-test `firestore.rules` with the Firebase Emulator Suite before broad public launch (and consider moving balance mutations/ad spend settlement to Cloud Functions if billing live payment rails).
5. **Payments & Billing:** Integrate real mobile money / bank / card processors (e.g., Flutterwave, Stripe, MTN MoMo API) on a hardened server before turning off `TEST DATA` flags.
6. **Secrets:** Ensure `GEMINI_API_KEY` is configured in production environment secrets.
