# RePlay — Where to Find Every Component

For each service you'll plug in, this is the exact signup URL, what page to grab the keys from, and what it unlocks in RePlay.

---

## 🔑 Services to sign up for (in priority order)

### 1. Cloudinary — real video + image uploads on CDN
**Sign up:** https://cloudinary.com/users/register_free (free tier: 25GB storage + 25GB bandwidth/month)
**Where to get keys:** Dashboard → **Settings** (top-right gear) → **API Keys** tab → copy:
- `Cloud Name`
- `API Key`
- `API Secret`
**Unlocks:** Real athlete video uploads (currently thumbnail-only), profile pics, story media.

### 2. Resend — transactional email
**Sign up:** https://resend.com/signup (free tier: 3,000 emails/mo, 100/day)
**Where to get key:** Dashboard → **API Keys** (left sidebar) → **Create API Key** → copy the `re_...` key
**Also need:** Verified sender domain — Dashboard → **Domains** → **Add Domain** → follow DNS steps.
**Unlocks:** Email verification on signup, password reset, tournament + opportunity alerts, sponsor application notifications.

### 3. Firebase — push notifications (Android)
**Sign up:** https://console.firebase.google.com (free)
**Steps:**
1. **Add project** → name it "RePlay" → skip Analytics (optional)
2. In project overview, click the **Android icon** to add an app
3. Package name: `com.replay.app` (or whatever's in `/app/frontend/app.json` → `android.package`)
4. Download **`google-services.json`** and hand it to me
**Unlocks:** Push notifications (only work after generating a device build via Emergent Publish, not in Expo Go).
**iOS:** Once you have an Apple Developer account ($99/yr), Firebase Console → **Add iOS app** → download `GoogleService-Info.plist` + create an APNs key from **Apple Developer → Certificates → Keys**.

### 4. Live Streaming (pick ONE provider)

**Option A — Mux** *(recommended, easiest, ~$25/mo starter)*
- **Sign up:** https://dashboard.mux.com/signup
- **Keys:** Settings → **Access Tokens** → **Generate new token** → copy `Access Token ID` + `Secret Key`
- **Unlocks:** RTMP ingest + HLS output + CDN, all automatic.

**Option B — 100ms** *(has a free tier for testing)*
- **Sign up:** https://dashboard.100ms.live/register
- **Keys:** Dashboard → **Developer** → **App Access Key** + **Management Token**
- **Unlocks:** WebRTC live streams (very low latency, ideal for interactive viewing).

**Option C — AWS IVS** *(if you're already on AWS)*
- **Console:** https://console.aws.amazon.com/ivs
- **Keys:** IAM → Access Keys with `AmazonIVSFullAccess` policy
- Costlier but scales infinitely.

### 5. Live Stripe (only when going live with real payments)
**Sign up:** https://dashboard.stripe.com/register (you probably already have an account)
**Toggle:** Top-right must show **"Live mode"** (not "Test mode")
**Where:** Developers (left sidebar) → **API Keys** → copy `sk_live_...`
**Webhook secret:** Developers → **Webhooks** → **Add endpoint** → URL: `https://yourdomain.com/api/stripe/webhook` → copy `whsec_...`
**Unlocks:** Real Premium subscription + marketplace payments. Currently we use `sk_test_emergent` which works end-to-end in test mode.

### 6. Sentry — error / crash tracking *(optional but strongly recommended)*
**Sign up:** https://sentry.io/signup/ (free: 5k errors/mo)
**Where:** Projects → **Create Project** → pick **React Native** for the app + **Python** for the backend → copy each project's **DSN**.
**Unlocks:** Crash traces with the `x-request-id` middleware I already added.

### 7. PostHog — product analytics *(optional)*
**Sign up:** https://us.posthog.com/signup or https://app.posthog.com (free: 1M events/mo)
**Where:** Project Settings → **Project API Key** (starts with `phc_...`)
**Unlocks:** Funnels, retention, feature-flag experiments.

### 8. Custom Domain
**Options** *(any registrar works)*
- Namecheap: https://www.namecheap.com (~₹800/yr for .com)
- Porkbun: https://porkbun.com (usually cheapest)
- Cloudflare Registrar: https://dash.cloudflare.com (at-cost, no markup)
**After buying:** point DNS to the deployment host (I'll give exact records when you deploy).

### 9. Apple Developer Account (needed only for App Store)
**Sign up:** https://developer.apple.com/programs/enroll ($99/yr)
**Google Play:** https://play.google.com/console (one-time $25)

### 10. Emergent Universal LLM Key
No signup — **just say "go"**. Powers auto-captions, moderation, AI search, smart hashtags.

---

## ✅ Already built (no keys needed)

- Auth (JWT + refresh rotation + logout revocation + brute-force lockout)
- Feed / stories / profile / challenges / explore / upload
- **In-app DMs + Team Chat** (polling, 4s)
- **Sponsor Marketplace** (5 brands + 6 listings + apply flow)
- **RePlay Premium** (Stripe Checkout via Emergent test wrapper)
- **Live Streaming** (list + viewer + go-live shell + HLS video playback via `expo-video`; **2 seeded live streams playing** a public test HLS URL now)
- GDPR/DPDP soft-delete
- Password policy + rate limiting + content moderation (word blocklist)
- MongoDB indexes on hot paths + request-id middleware + `/api/health`

## ❌ Removed per your request
- Tournament organizer dashboard

## 🛠 Code-only next batch (no keys — say "do the next batch")
- Cursor pagination on feed / messages / notifications
- Redis caching for feed + leaderboard
- WebSocket chat (replace 4s polling)
- Modularize `server.py` into per-feature routers
- Full pytest CI setup
