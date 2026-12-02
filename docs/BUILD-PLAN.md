# Buyer Intent Agent: implementation plan

> **Status (2 Dec 2026):** A POC was built using only free Vercel services, with no Supabase and no FastAPI. It's at `/agent`; see the README section "Buyer Intent Agent". This plan is still the path to production: login, multi-tenancy with Postgres and row-level security, and live provider integrations.

This plan responds to the "Master build prompt: AI Buyer Intent Agent" spec. It follows the spec's Phase 1 and Phase 2: inspect the repository, then plan before building.

## 1. What already exists (Phase 1 inspection)

The repo is one Next.js 16 app (App Router, React 19, TypeScript, zod). It's deployed on Vercel, stores data in Upstash Redis, and uses Claude (`claude-opus-5-5`) with structured output.

| Spec module | Existing code | Status |
| --- | --- | --- |
| 2. Website tracking | `components/Tracker.tsx`, `app/api/track` | Works on our own demo site only. A cookie stands in for visitor identification. |
| 3. Social engagement | `lib/engagement-data.ts` | Sample newsletter and LinkedIn data only, using fictional `.example` people. |
| 4. Company matching | `lib/buyers.ts` (`analyseBuyers`) | Joins people to companies by a hard-coded firm id. There is no resolution and no confidence score. |
| 5. Intent scoring | `lib/scoring.ts`, `lib/buyers.ts` | Rules-based, with recency weighting and explanations. Weights are hard-coded, and there are no snapshots. |
| ICP | `lib/icp.ts` | A single hard-coded ICP with no settings UI. |
| 6. Research agent | `lib/enrich.ts`, `lib/buyer-agent.ts` | Homepage enrichment, plus Claude notes that pass a fact check. There is no web research and no list of sources. |
| 7. Outreach | "Copy email" template | No AI drafts and no approval step. |
| 8. Landing pages | `app/for/[slug]`, `lib/pipeline.ts`, `lib/grounding.ts` | Strong: fixed template, 6-check fact check, retry, rules fallback. Pages publish automatically, with no approval step. |
| 9. Dashboard | `app/dashboard`, `app/dashboard/buyers` | Two demo views. There is no company detail page and no sidebar app shell. |
| 10. Notifications | `lib/notify.ts` | On-screen toast, plus Slack via a webhook. No email and no daily digest. |
| 11. Feedback | Booking events only | None. |
| 1. Auth, tenants, onboarding | None | Single tenant, no login. |
| Database | `lib/store.ts` | The whole database is one JSON value in Redis. This isn't suitable for multiple tenants. |

**What can be reused:** the fact-check guardrail, the Claude structured-output pattern with fallbacks, enrichment, the landing page template and its pipeline, the scoring explanations, and the Buyer Finder UI pieces. The Fernway demo becomes a clearly labelled **demo workspace**.

## 2. Architecture decisions

1. **One TypeScript service, no FastAPI in V1.** The spec says to keep an established architecture. All existing AI, scoring and fact-check code is TypeScript, and a second Python service would double the deploy, auth and testing work. We'd use zod where the spec says Pydantic, and Next.js API routes on Vercel Functions as the backend.
2. **Supabase for Postgres, Auth and row-level security**, added through the Vercel Marketplace the same way Upstash was. This uses the spec's schema, plus `audit_log`, `jobs` and `daily_digests`, with `client_id` row-level security on every table. Upstash stays in place for rate limiting and locks.
3. **Background jobs:** Vercel Cron for daily scoring snapshots and the digest. Research and outreach run as idempotent jobs in a `jobs` table, kicked off with `after()` and retried by cron.
4. **LLM:** Claude by default, behind a small provider interface so another provider can be configured. Every AI output is validated with a schema *and* fact-checked against its sources.
5. **Styling:** keep the current hand-written CSS design system rather than introducing Tailwind/shadcn, and add a sidebar app shell. (This is easy to switch if you prefer Tailwind.)

### Social collection: permitted methods only

LinkedIn's User Agreement prohibits scraping and bots, even with your own logged-in session. Meta's terms restrict the same for Instagram. Because of that, I won't build Playwright collection for either platform. The spec's fallback rule ("supported API, manual import, or human-assisted workflow") applies instead:

- **Instagram:** the official Instagram Graph API. For a Business or Creator account, it returns comments, with the commenter's username, on the account's own posts. Setting it up needs a Meta app.
- **LinkedIn:**
  - **CSV and manual import** of people who engaged, which an admin can copy from the post's reactions list. This works today.
  - **An adapter for the Community Management API**, which reads organisation post comments and reactions. It needs LinkedIn to approve your app, so it's marked *pending* until they do.
- **Newsletter:** a CSV import from your email platform's engagement export, plus a webhook adapter.

## 3. Milestones

Each milestone is deployed and tested before the next one starts.

| # | Milestone | Done when |
| --- | --- | --- |
| M0 | Commit the Buyer Finder (still uncommitted) | It's pushed to GitHub. |
| M1 | **Foundation:** Supabase schema, migrations and row-level security; sign-up and sign-in; onboarding (company, site, product, ICP, exclusions, case studies, notification preferences); a store layer on Postgres; a seeded demo workspace | Two test tenants can't see each other's data; the onboarding ICP drives scoring. |
| M2 | **Website signals:** an installable `<script>` snippet (one line or Google Tag Manager), an `/api/ingest` endpoint with site key, dedupe and rate limit, visitor-ID adapters (mock plus an RB2B webhook with signature check), and company resolution (domain first, confidence, never merged on name alone) | Events from an external test page land on the right company, or are marked anonymous or uncertain. |
| M3 | **Social and newsletter signals:** CSV and manual import, the Instagram Graph API adapter, and the LinkedIn API adapter (pending) | Imported engagers are matched to companies, and repeat engagement is tracked. |
| M4 | **Intent scoring v2:** per-tenant weights, decay, daily snapshots, trend, the High/Medium/Low bands from the spec, and readable explanations | Scores reproduce from snapshots, and the explanation lists every point. |
| M5 | **Research agent:** company research (site pages, plus optional web search with cited sources) and decision-maker ranking from public leadership pages | Its output matches the spec's JSON schema, every claim has a source, and it never says a person visited the site. |
| M6 | **Outreach and approval:** email and LinkedIn drafts that pass the fact check; landing pages saved as drafts until approved; logos used only once approved | Nothing is published or marked "contacted" without the owner's approval. |
| M7 | **Dashboard app:** sidebar with Overview, Companies (filters), Company detail (timeline, signals, people, research, drafts, page, outcome), People, Signals, Outreach, Pages, Integrations, ICP, Notifications, Settings | Usable on desktop and mobile. |
| M8 | **Daily digest:** Slack (existing webhook) and email (Resend), at the configured delivery time | The digest arrives with minimal personal data. |
| M9 | **Feedback:** outcome statuses, which signals correlate with outcomes, and suggested weight changes the owner approves | Weights change only after the owner approves. |
| M10 | **Hardening:** audit log, retention and deletion, tests (tracking, webhooks, dedupe, matching, scoring, AI validation, tenant isolation), API docs, install guide, deploy guide | The end-to-end acceptance run in spec section 12 passes on the demo dataset. |

## 4. Accounts and credentials needed from you

| For | What | Needed by |
| --- | --- | --- |
| Database and auth | A Supabase project (via the Vercel Marketplace; you accept the terms) | M1 |
| Visitor identification | An RB2B or Dealfront account and webhook secret (paid). Until then a mock provider, labelled as such, is used. | M2 (live) |
| Instagram | A Meta developer app linked to an Instagram Business account | M3 (live) |
| LinkedIn | A LinkedIn developer app, with approval for the Community Management API | M3 (live); CSV import works without it |
| Email digest | A Resend account and API key, plus a verified sender domain | M8 |
| Slack | The existing `SLACK_WEBHOOK_URL` | Already supported |
| AI | `ANTHROPIC_API_KEY` | Already set |

You'll add every secret yourself, through Vercel or `.env.local`. Integrations without credentials ship with their interface, a mock provider and setup docs, and are shown as **Pending** in the Integrations page.

## 5. Scope guardrails (from the spec)

- **Not built in V1:**
  - automatic DMs or emails;
  - CRM sync;
  - email open and click tracking on outreach;
  - an agency multi-client admin panel;
  - autonomous retraining.
- **Mock data** appears only in the demo workspace, with a visible label.
- **Identification is never presented as certain:** each match carries its source, confidence and timestamp.
