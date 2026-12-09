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
3. Create a MySQL DB in hPanel; set `DATABASE_URL`, then run `npm run db:push` once (app terminal/SSH).
4. Add all variables from `.env.example` as environment variables, then redeploy.
5. Cron every 5 min (hPanel → Cron Jobs or cron-job.org):
   `curl -s -H "Authorization: Bearer $CRON_SECRET" https://reframeposts.site/api/cron/publish`
6. Polar: product "Reframe Lifetime" ($49 one-time). Checkout link success URL `https://reframeposts.site/onboarding`, return URL `https://reframeposts.site/signup`. Webhook `https://reframeposts.site/api/webhooks/polar`, format Raw, events `order.paid` + `order.refunded`; put the secret in `POLAR_WEBHOOK_SECRET`.
7. LinkedIn app (Share on LinkedIn + Sign In with LinkedIn using OpenID Connect): redirect `https://reframeposts.site/api/linkedin/callback`.
8. Google OAuth client: redirect `https://reframeposts.site/api/auth/callback/google`.

## Status
Implemented: landing + live demo, signup/checkout redirect, onboarding, dashboard (paste → 3 versions → post now / queue), queue (reorder, edit, delete, slots), billing, cron publisher (3 retries, row locking), Polar webhook (idempotent, refunds), encrypted LinkedIn tokens, per-user query scoping, rate limits (3/day anonymous, 50/day paid).
Not yet: X OAuth "top posts" list (paste-a-tweet is the MVP input), email magic-link login, analytics. Terms/Privacy are placeholders. Not yet exercised against live Polar/LinkedIn/Groq credentials.
