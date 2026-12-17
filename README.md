# Reframe

Turn your best tweets into LinkedIn posts, then schedule them. $100 one-time (Polar).
Stack: Next.js 15 (App Router) · Tailwind 4 · MySQL + Drizzle · Auth.js (Google) · Anthropic, NVIDIA and Groq · LinkedIn Posts API · Polar · Resend.

## AI routing
Free drafts use Groq (llama-3.1-8b-instant), then NVIDIA. Free Hook Checker uses GROQ_MODEL (default openai/gpt-oss-120b), then NVIDIA. Configure at least one of GROQ_API_KEY or NVIDIA_API_KEY for free tools. Paid and admin requests prefer Claude, then NVIDIA, then Groq. Missing keys are skipped.

## Run locally
```
cp .env.example .env.local   # fill in values
npm install
npm run db:push              # creates tables in MySQL
npm run dev
```

## Deploy on Hostinger (Business / Cloud, Node.js apps)
1. hPanel → Websites → Add website → **Node.js Apps** → import this GitHub repo (`Jinanalyst/reframepost`, branch `main`).
2. Framework Next.js, build `npm run build`, start `npm start`, Node 22.
3. Create a MySQL DB in hPanel; set `DATABASE_URL`. New DB: run `npm run db:push` once (or paste `setup.sql` in phpMyAdmin). Existing DB: paste each file in `migrations/` in order into phpMyAdmin → SQL, once.
4. Add all variables from `.env.example` as environment variables, then redeploy.
5. Cron **every minute** (hPanel → Advanced → Cron Jobs → Custom, `* * * * *`):
   `curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://reframepost.site/api/cron/publish > /dev/null 2>&1`
   It posts due LinkedIn posts (atomic row claim, 3 retries with backoff) and runs the daily X sync.
   Approval rule: nothing posts without the user's "Approve & schedule" click (`drafts.approved_at`, migration 0003). Editing a post clears it, and the worker re-checks it right before every publish.
6. Polar: product "Reframe Lifetime" ($100 one-time). Checkout link success URL `https://reframepost.site/onboarding`, return URL `https://reframepost.site/signup`. Webhook `https://reframepost.site/api/webhooks/polar`, format Raw, events `order.paid` + `order.refunded`; put the secret in `POLAR_WEBHOOK_SECRET`.
7. LinkedIn app (Share on LinkedIn + Sign In with LinkedIn using OpenID Connect): redirect `https://reframepost.site/api/linkedin/callback`.
8a. X app (OAuth 2.0, Web App): callback `https://reframepost.site/api/x/callback`, app permissions "Read and write" (only admins are ever asked for the write scopes).
8. Google OAuth client: redirect `https://reframepost.site/api/auth/callback/google`.

## Voice DNA
Every LinkedIn version is written in the user's own voice, learned from their X posts.
- Run `migrations/0008_voice_dna.sql` once before deploying (tables `voice_profiles`, `voice_profile_history`, `voice_edits`, `api_calls`). Same file as the earlier `0007_voice_dna.sql`; running it twice is harmless.
- Onboarding (`/onboarding`): connect X (read-only) → first import of up to 200 own posts (no retweets/replies; link-only posts skipped) → "Learning how you write..." → side-by-side "Generic AI" vs "Your voice". Under 20 usable posts, or X failing/rate-limited: the user pastes 10+ posts instead.
- Imported posts live in `tweets` and also feed Top tweets; later syncs use `since_id`, at most once a day when the user opens the app (`X_CRON_SYNC=true` restores the daily cron sync).
- The full profile (`lib/voice-dna`) drives the rewrite prompt; it also keeps the simple voice settings (`users.voice_samples`, `lib/voice.ts`) in step, so `guard` and the Create page agree with it. "Remember this" on Create updates the profile too.
- Banned phrases: `lib/voice-dna/banned.ts` (add one line to ban another). A hit triggers one regeneration, then a mechanical fix; the usual `guard` checks still run.
- Learning: a post the user edited by hand and then approved stores generated vs final text; every 5 edits the profile is updated. `/dashboard/voice` shows the profile (editable), its history and "Undo this change".
- Per-user API call log: `api_calls` (x_read, ai_rewrite, ai_voice_analyze, ai_voice_compare, ai_voice_learn per day).

## X Autopilot (admin only)
`/admin/autopilot`: the admin approves a batch of X posts once and the existing cron publishes them on schedule. Everyone else gets a 404.
- Run `migrations/0004_x_autopilot.sql` once before deploying. Reconnect X from the Autopilot page to grant `tweet.write` + `media`.
- Posts: import (paste with `---` lines or CSV `text,date,time,image`) or "Write 30 posts" (existing AI chain). Only approved posts publish; any edit sends a post back to draft. Duplicates and near-duplicates are refused.
- Publishing runs inside `/api/cron/publish` (every minute). Each post is claimed with one conditional UPDATE. Timeout or unclear answer → `needs_check`, never retried. Rate limit → waits for the reset. Expired login or restricted account → pauses everything. A slot missed by more than 2 hours moves to the next free slot.
- Cost: prices in `lib/autopilot/config.ts`; hard monthly cap `AUTOPILOT_MONTHLY_CAP_USD` (default $5).
- Test mode: `AUTOPILOT_DRY_RUN` is on unless set to `false`. Tests: `npm test`.

## Status
Implemented: landing + live demo, signup/checkout redirect, onboarding, dashboard (paste → 5 versions: Story, Insight, List, Contrarian, Short → approve & post now / approve & schedule), queue (drafts awaiting approval, edit → back to draft, reschedule, delete, slots), billing, cron publisher (3 retries, row locking), Polar webhook (idempotent, refunds), encrypted LinkedIn tokens, per-user query scoping, rate limits (five complete drafts per free account per UTC day, five per browser and IP per UTC day for guests, unlimited paid AI rewrites and hook checks, three manual X syncs per day).
Also: X OAuth + daily sync + top-tweet scoring, admin (`ADMIN_EMAILS`, `/admin`).
Images: up to 4 JPG/PNG per post (5 MB each). Photos from a picked tweet attach automatically; users can add their own. Files are kept in MySQL (`post_images`, migration 0002) until 7 days after posting and uploaded to LinkedIn only at publish time.
Not yet: email magic-link login, analytics. Terms/Privacy are placeholders. Not yet exercised against live Polar/LinkedIn/Groq credentials.

Voice DNA stores either legacy sample arrays or {samples,profile} in the existing voice_samples JSON column. The dashboard suggests preferences after two matching edits using local counters. Anti-Slop Guard checks wording patterns and numbers, not factual accuracy.

### Growth feedback loop

- **Content Studio** gives live Viral and Conversion draft scores. Each score shows the editorial checks it passed and the suggested changes. These scores do not estimate reach, conversion probability, or sales.
- **Analytics** compares observed outcomes from linked drafts. Performance Learning requires distinct drafts from the same tracked channel, at least 100 logged impressions on each link, and at least three observed events on the stronger link. Missing outcome data are not treated as zero. Outcomes can include manual entries; an observed difference suggests an experiment, not cause.
- **Content Strategy** uses the last 90 days of existing tracking data. When there's a usable signal, the AI uses it as a hypothesis for the first idea in next week's plan. Otherwise the plan remains based on the business profile and available source posts. No new database migration or analytics provider is required.
