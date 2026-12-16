# Reframe

Turn your best tweets into LinkedIn posts, then schedule them. $49 one-time (Polar).
Stack: Next.js 15 (App Router) · Tailwind 4 · MySQL + Drizzle · Auth.js (Google) · Anthropic, NVIDIA and Groq · LinkedIn Posts API · Polar · Resend.

## Unified marketing workspace

Start at `/dashboard/marketer`. Sign in and save Profile once. Old `/growth?view=...` bookmarks redirect within the workspace. The original Voice DNA shortcut still opens the editor or the public guide.

| Screen | Previous Growth views | Workflow |
| --- | --- | --- |
| Today | Overview, 30-Day Growth Plan | Check today's tasks and use paid chat. |
| Strategy | Content Strategy | Open free weekly templates or generate a lifetime plan from the latest results. |
| Studio | Create, Calendar | Draft a post. For lifetime LinkedIn posts, open the saved draft, insert a tracking link on your profile's HTTPS origin, review the final text, then approve and schedule. Manage the queue from the calendar. |
| Analytics | Analytics, Conversions, Growth Coach | Compare rolling 7/30/90-day windows, inspect links, record events and review coaching. |
| Profile | Settings | Edit the shared business profile, goals, posting frequency and audience. |

Free accounts retain basic tasks, topic templates and the existing five-draft daily allowance. AI planning, chat, link creation, event editing, AI coaching and scheduling keep their paid/admin gates. During the first seven local calendar days, one fixed task covers profile, publication, link creation, click review, event setup, conversion review or weekly review. It counts toward the five planned tasks and survives regeneration. Manual and chat additions keep their existing limits. Free users can use external site tools for tracking exercises.

Only `marketer_profiles`, `marketer_plans` and `marketer_tasks` hold active profile, strategy and task data. Old strategy cache entries remain archived. Only weekly coaching uses `growth_reports`. Strategy context compares the last 7 and 30 days to the preceding equal windows. Missing measurements remain unknown. Clicks alone never count as visits or conversions.

### Upgrade an existing MySQL 8 or MariaDB 10.6 database

1. Back up the DB and verify a restore on a disposable copy. Confirm earlier migrations through 0006, including Growth tables. Apply `migrations/0007_ai_marketer.sql` once if missing. Check that the migration account has ALTER and TRIGGER permissions.
2. Pause profile and mission edits on old instances. Keep the tracking endpoints online. Run `migrations/0008_unify_growth_marketer.sql` **once** on the selected DB before serving this version. Keep the app URL and GROWTH_SECRET (or AUTH_SECRET fallback) unchanged. DDL commits independently. If migration stops, inspect applied statements and restore the affected tables from backup before retrying.
3. Check `SELECT COUNT(*) FROM growth_profiles g LEFT JOIN marketer_profiles m ON g.user_id=m.user_id WHERE m.user_id IS NULL` returns zero. Verify a mixed account and a Growth-only account. Existing nonblank Marketer fields win. Start date and legacy completions are retained. The three growth_profiles_no_* triggers reject writes to the archive. Do not run db:push as an upgrade.
4. Deploy the matching app, reopen profile edits and check free and lifetime flows. Existing `/r/[id]` identifiers and `/api/growth/events` payloads/authentication stay valid. For rollback, pause edits, preserve any new Marketer edits, and remove only the three archive triggers before switching back to the old writer. Never roll back live click/event rows.

Run `npm ci`, `npm test` and `npm run build` on Node 24. The Marketer checks workflow runs migrations and HTTP checks against disposable databases using `tests/marketer-smoke.mjs`. Never point the fixture at production.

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
3. Create a MySQL DB in hPanel; set `DATABASE_URL`. New DB: run `npm run db:push` once (or paste `setup.sql` in phpMyAdmin). For an existing database, follow the upgrade sequence above and run only outstanding migrations.
4. Add all variables from `.env.example` as environment variables, then redeploy.
5. Cron **every minute** (hPanel → Advanced → Cron Jobs → Custom, `* * * * *`):
   `curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://reframepost.site/api/cron/publish > /dev/null 2>&1`
   It posts due LinkedIn posts (atomic row claim, 3 retries with backoff) and runs the daily X sync.
   Approval rule: nothing posts without the user's "Approve & schedule" click (`drafts.approved_at`, migration 0003). Editing a post clears it, and the worker re-checks it right before every publish.
6. Polar: product "Reframe Lifetime" ($49 one-time). Checkout link success URL `https://reframepost.site/onboarding`, return URL `https://reframepost.site/signup`. Webhook `https://reframepost.site/api/webhooks/polar`, format Raw, events `order.paid` + `order.refunded`; put the secret in `POLAR_WEBHOOK_SECRET`.
7. LinkedIn app (Share on LinkedIn + Sign In with LinkedIn using OpenID Connect): redirect `https://reframepost.site/api/linkedin/callback`.
8a. X app (OAuth 2.0, Web App): callback `https://reframepost.site/api/x/callback`, app permissions "Read and write" (only admins are ever asked for the write scopes).
8. Google OAuth client: redirect `https://reframepost.site/api/auth/callback/google`.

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
Not yet: email magic-link login. Terms/Privacy are placeholders. Not yet exercised against live Polar/LinkedIn/Groq credentials.

Voice DNA stores either legacy sample arrays or {samples,profile} in the existing voice_samples JSON column. The dashboard suggests preferences after two matching edits using local counters. Anti-Slop Guard checks wording patterns and numbers, not factual accuracy.
