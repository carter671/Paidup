# PaidUp

Invoicing, client payments, accounts-receivable follow-up, and light bookkeeping for contractors, agencies, and bookkeepers. One workspace is one business. The marketing line is “Get paid without chasing it.”

This repository is an MVP. Stripe runs in **test mode only**. Live secret keys are refused in code.

## What works

- Email and password sign-up and sign-in, Google sign-in when configured, magic link, email verification, password reset, sessions, and sign-out. Better Auth stores scrypt password hashes. Auth routes are rate-limited.
- PaidUp Pro is $297/month (`PAIDUP_PLAN_CENTS`). Annual is exactly 12 × that price, with no extra discount. The $997 done-for-you launch (`PAIDUP_SETUP_FEE_CENTS`) is charged at signup on monthly and waived on annual. There is no free trial. The 60-day guarantee is a draft on `/guarantee`.
- Add-ons: extra seats, monthly bookkeeping review, accounting sync, payment plans and late fees, white-label pay page. The upgrade page and the Stripe customer portal are in the app.
- Clients, invoices (tax, discounts, partial payments, manual mark-paid, recurring, PDF), and a public pay page. Card and ACH use Stripe Connect Express destination charges when the business has finished Connect onboarding.
- Reminder sequence (default 3, 7, and 14 days overdue), logged every time. Email goes through Resend or is written to the database.
- Industry templates (general contractor, remodeling, roofing, HVAC, plumbing, electrical, concrete, painting, landscaping, flooring, handyman, home builder, dumpster rental, and a generic service business). Onboarding picks one and loads a price book, terms, deposit, tax, and reminder cadence. Switch later under Settings.
- Estimates with a customer signature, deposits, progress draws with retainage, change orders, and conditional or unconditional lien waivers. Jobs track budget against expenses and sub bills. Dumpster rentals bill extra days and scale-ticket tons when the container is picked up.
- Customer portal for invoices, estimates, and change orders. Reports for cash, AR aging, sales tax, job margin, and 1099 vendors, with a CSV export.
- Dashboard: collected, outstanding, overdue, DSO, aging, 30-day forecast, slowest payers, activity, morning brief.
- Plaid Link in sandbox: token exchange, encrypted access token, `/transactions/sync`, balances, webhooks, disconnect and reconnect.
- Accounting: a provider interface with a Merge.dev implementation (QuickBooks Online, Xero, FreshBooks, Sage, Zoho Books, Wave, and the other accounting platforms Merge supports) and a direct QuickBooks Online sandbox adapter. CSV and Excel import with column mapping. REST API (`pu_test_` keys) and signed outbound webhooks.
- Background jobs for reminders, categorization, the daily brief, recurring invoices, late fees, sync, and collections.
- AI copy uses **xAI Grok** by default (`XAI_API_KEY`, OpenAI-compatible `https://api.x.ai/v1`, model from `XAI_MODEL`). Set `LLM_PROVIDER=openai` to swap. One key, owned by PaidUp. Per-workspace token and cost logs, plus a daily call and token cap. No key means a deterministic template.

## Local setup

Requirements: Node 22, PostgreSQL 16.

```bash
docker compose up -d
cp .env.example .env
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000.

Demo businesses (labeled demo data). Cole owns all three; the header switches between them:

- Northfield Contracting, general contractor
- Pine Roofing Co., roofing
- Harbor Roll-Off, dumpster rental

Demo workspace (fictional Northfield Contracting, labeled demo data):

- Owner `cole@northfield.example` / `Demo-paid1`
- Teammate `alex@northfield.example` / `Demo-paid1`

Without Resend, verification and magic links are stored. In development, read them at http://localhost:3000/dev/inbox.

```bash
npm test
npm run typecheck
npm run jobs
```

`POST /api/cron` with `Authorization: Bearer $CRON_SECRET` runs the same agents. On Vercel, call that route from a daily cron.

## Environment

See `.env.example`. The important groups:

| Group | Variables |
| --- | --- |
| App | `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` |
| PaidUp billing | `PAIDUP_PLAN_CENTS` (29700), `PAIDUP_SETUP_FEE_CENTS` (99700), `PAIDUP_DFY_CENTS` (99700), `PAIDUP_ONBOARDING_CAP` (10). Annual is 12 × monthly with the launch fee waived. Bonus value env vars stay blank until set. |
| Stripe test | `STRIPE_SECRET_KEY` (`sk_test_…`), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_…`), `STRIPE_WEBHOOK_SECRET` |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Email | `RESEND_API_KEY`, `EMAIL_FROM` |
| AI | `LLM_PROVIDER=xai`, `XAI_API_KEY`, `XAI_MODEL`, `XAI_BASE_URL`, `AI_DAILY_CALL_LIMIT`, `AI_DAILY_TOKEN_LIMIT`. Optional `OPENAI_*` when the provider is `openai`. |
| Plaid | `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV=sandbox` |
| Merge | `MERGE_API_KEY` |
| QuickBooks | `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REDIRECT_URI`, `QBO_BASE_URL` (sandbox host) |

Sandbox habits:

- Stripe card `4242 4242 4242 4242`, any future date, any CVC. Forward webhooks with `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
- Plaid sandbox credentials are `user_good` / `pass_good` inside Link.
- Connect onboarding in test mode uses Stripe’s test data. Until charges are enabled, the pay page records a payment in PaidUp and says it did not charge a card.
- Cost figures on AI usage are estimates from `src/lib/llm-cost.ts`, not an xAI invoice.

## Deploy

Vercel + hosted Postgres (Neon, Supabase, or RDS).

1. Set every variable from `.env.example` on the project. Keep Stripe, Plaid, and QuickBooks on their test or sandbox credentials until you are ready for a real launch.
2. `npx prisma db push` against the hosted database (or check in a migration when you freeze the schema).
3. Build command `npm run build`. Do not run the seed against production customer data.
4. Add a Vercel Cron that `POST`s `/api/cron` with the bearer secret.
5. Point Stripe, Plaid, and Merge webhooks at `/api/stripe/webhook`, `/api/plaid/webhook`, and your accounting sync. QuickBooks redirect URI must match `QBO_REDIRECT_URI`.

## API

```
Authorization: Bearer pu_test_…
GET  /api/v1?resource=clients|invoices|payments
POST /api/v1?resource=clients      { "name", "email" }
POST /api/v1?resource=invoices     { "clientId", "description", "unitAmountCents", "dueDate" }
POST /api/v1?resource=payments     { "invoiceId", "amountCents" }
```

Outbound webhooks send `X-PaidUp-Event` and `X-PaidUp-Signature: sha256=<hmac of the raw body>`. The signing secret is shown once when you create the endpoint.

## Tests

`npm test` covers invoice totals and tax, partial payments, aging buckets, DSO, the trial-to-subscription setup fee, reminder scheduling, forecast weeks, CSV mapping, deposit matching, auth-style rate limits, AI cost estimates, and token encryption.

## Stubbed versus real

Real when the env vars are set: Stripe test charges and Connect, Stripe billing and the setup-fee invoice item, Resend, xAI or OpenAI chat completions, Plaid sandbox Link and transaction sync, Merge accounting import and payment push, QuickBooks Online sandbox OAuth, query, and payment create.

Without those keys the product still runs: email is logged, AI copy uses templates, the pay page records a payment instead of charging, and integration buttons explain which variable is missing. They do not pretend a bank or ledger sync succeeded.

## Still left for a production launch

- A verified sending domain and a real From address.
- Plaid production approval, and production keys for Merge or Codat-class accounting if you outgrow the sandbox.
- Live Stripe keys, Connect platform profile, and a reviewed application fee policy. This build will not load `sk_live_` keys.
- Terms, privacy, and a DPA written by counsel. The pages in the app are drafts.
- A production migration history, backups, and a shared rate-limit store if you run more than one server.
- Webhook signature verification for Plaid’s JWT (the route reacts to item and sync codes; add JWT verification before production).
- Tax compliance, ACH mandate copy, and refund tooling.
