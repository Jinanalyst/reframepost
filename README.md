# Reframe

Turn your best tweets into LinkedIn posts, then schedule them. $49 one-time (Polar).
Stack: Next.js 15 (App Router) · Tailwind 4 · MySQL + Drizzle · Auth.js (Google) · Groq · LinkedIn Posts API · Polar · Resend.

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
6. Polar: product "Reframe Lifetime" ($49 one-time). Checkout link success URL `https://reframepost.site/onboarding`, return URL `https://reframepost.site/signup`. Webhook `https://reframepost.site/api/webhooks/polar`, format Raw, events `order.paid` + `order.refunded`; put the secret in `POLAR_WEBHOOK_SECRET`.
7. LinkedIn app (Share on LinkedIn + Sign In with LinkedIn using OpenID Connect): redirect `https://reframepost.site/api/linkedin/callback`.
8a. X app (OAuth 2.0, Web App, read-only): callback `https://reframepost.site/api/x/callback`.
8. Google OAuth client: redirect `https://reframepost.site/api/auth/callback/google`.

## Status
Implemented: landing + live demo, signup/checkout redirect, onboarding, dashboard (paste → 5 versions: Story, Insight, List, Contrarian, Short → approve & post now / approve & schedule), queue (drafts awaiting approval, edit → back to draft, reschedule, delete, slots), billing, cron publisher (3 retries, row locking), Polar webhook (idempotent, refunds), encrypted LinkedIn tokens, per-user query scoping, rate limits (3/day anonymous, 50/day paid).
Also: X OAuth + daily sync + top-tweet scoring, admin (`ADMIN_EMAILS`, `/admin`).
Images: up to 4 JPG/PNG per post (5 MB each). Photos from a picked tweet attach automatically; users can add their own. Files are kept in MySQL (`post_images`, migration 0002) until 7 days after posting and uploaded to LinkedIn only at publish time.
Not yet: email magic-link login, analytics. Terms/Privacy are placeholders. Not yet exercised against live Polar/LinkedIn/Groq credentials.
