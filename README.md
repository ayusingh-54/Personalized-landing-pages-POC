# Personalised landing pages for high-intent visitors (POC)

A working demo of the full loop. A B2B company's website spots visitors who are close to buying. When a company crosses the intent threshold, the app builds a landing page for that company, checks every claim on it against the case study library, and alerts the owner, who sends the link to the prospect.

The demo business is **Fernway**, a fictional hiring platform for talent acquisition teams. Its site has a home page, pricing, and 5 case studies covering manufacturing, healthcare, retail, logistics and software.

## Run it

```powershell
npm install
npm run dev
```

| URL | What it is |
| --- | --- |
| http://localhost:3000 | Fernway's website (the demo bar at the top picks which company you are "browsing as") |
| http://localhost:3000/dashboard | The owner's dashboard |
| http://localhost:3000/for/graco-7f3a | Pre-generated backup page (Graco) |
| http://localhost:3000/for/allbirds-c21e | Pre-generated backup page (Allbirds) |

### Optional: use Claude as the writer

Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. The writer then runs on `claude-opus-5-5` with structured output. Server-side refusal fallback is turned on (`fallbacks: "default"`).

Without a key, a rules-based writer fills the same slots from the same library. The demo works either way, and the dashboard header shows which writer is active. The app only reads `ANTHROPIC_API_KEY`. It ignores any other Anthropic credentials or base URL set in your shell.

### Optional: Slack alerts

Set `SLACK_WEBHOOK_URL` (an incoming webhook) in `.env.local`. "Page ready" and "call booked" alerts then go to Slack as well as the on-screen toast.

## Demo script (about 3 minutes)

1. Open `/dashboard`. 7 companies are listed. Graco and Allbirds are already high intent with pages ready; these are the backups. Flexport (45) and One Medical (35) are still **Watching**.
2. Open the website in a second tab and set **Browsing as → Flexport**. Click **Pricing**.
3. On the dashboard, Flexport jumps to 70, turns **Generating**, and the expanded row shows each step: enrichment from flexport.com, the writer, the fact check, publishing. A toast appears with **Open** and **Copy link**.
4. Open the page. It shows Flexport's logo, a logistics headline, 3 likely pain points, and the 2 best-fit case studies (Kestrel Freight first, because Flexport already read it). There is also a booking widget.
5. Book a slot on the page. The dashboard shows a **Call booked** alert.
6. One Medical needs a case study read plus one more pricing visit. You can trigger them from the website, or with **+ Case study** and **+ Pricing** in its row.
7. **Add a company by domain** lets you add anyone, even the prospect in the room. Then simulate visits to trigger their page live.

**Reset demo data** (in the dashboard's Demo controls panel) puts everything back to this starting state.

## Buyer Finder (`/dashboard/buyers`)

An agent that finds likely buyers among people engaging with the newsletter and LinkedIn page, before they ever hit the pricing page.

1. **Collect:** newsletter opens, clicks and replies, plus LinkedIn likes, comments, reposts, follows and page visits. This is sample data in `lib/engagement-data.ts`: 25 fictional people at 16 fictional `.example` companies.
2. **Join:** people are grouped by company, and website visit scores are added for companies also tracked on the site.
3. **Score engagement:** clicks and replies count more than opens, and a pricing-link click counts most. Recent activity counts more than old activity. A company gets extra points when several people are engaging or when it is active on 2+ channels.
4. **Score ICP fit** (`lib/icp.ts`): industry 30, size 25, region 15, ERP 15, and who is engaging 15. Competitors, consultancies, existing customers, students and job seekers are set aside.
5. **Rank:** buyer score = ½ fit + ½ engagement. Companies are tiered Hot, Warm, Nurture, or Poor fit (fit under 60, however engaged).
6. **Analyse:** Claude writes a note for the top 10: why now, who to contact, which customer story to lead with, and the next step. It also writes a short brief for the sales lead. Each note is fact-checked against that company's own data: every number must appear in it, the contact must work there, no other prospect may be named, and markup is rejected. A note that fails the check is replaced by a rules-based one.
7. **Act:** **Watch on website** adds the company to the visitor dashboard. **Generate page** builds its personalised landing page straight away.

`npm run check-grounding` also tests that the buyer-note check rejects invented numbers, wrong contacts, other prospects' names and markup.

## Buyer Intent Agent (`/agent`)

A fuller proof of concept built on the pieces above. It runs entirely on free Vercel services: Upstash Redis free tier for storage, Vercel Cron (once a day on the Hobby plan) for the digest, and Vercel Functions for everything else. It's a single workspace with no login.

| Page | What it does |
| --- | --- |
| Overview | Companies worth contacting today, intent bands, rising intent, drafts awaiting approval, latest signals, digest status, audit log |
| Companies | The lead list, with filters (intent, industry, size, location, signal source, activity date, outreach status) |
| Company detail | Score breakdown, ICP fit, timeline, people, AI research, outreach drafts, the draft landing page, outcome, and data deletion |
| People | Everyone who engaged, plus **uncertain matches** where a source gave only a company name. These need your confirmation, because a name alone never merges records. |
| Signals | Raw de-duplicated activity, plus a CSV import for LinkedIn, Instagram and newsletter engagement |
| Outreach | Approval queue: draft → approve → you send it yourself → mark contacted → record the outcome |
| Landing pages | Agent pages are **offline drafts** until you approve and publish them. Preview with `?preview=1`. |
| Insights | Which signals came before good outcomes, with suggested weight changes. Weights change only when you click **Apply**. |
| Install & integrations | Tracking snippet, Google Tag Manager and CMS install steps, webhook URLs, a test identification form, integration status, and demo data on/off |
| ICP & settings | Business, ICP, exclusions, scoring weights, thresholds, half-life, page patterns, notifications |

**How the pieces fit:**

1. **Signals come in:**
   - **Snippet:** `<script async src="https://YOUR-APP/t.js" data-site="KEY">` sends page views to `/api/agent/ingest`. The site key is checked, requests are rate-limited, and duplicates within 30 minutes are dropped.
   - **Visitor-ID providers** post to `/api/agent/webhooks/rb2b` or `/generic`. Requests must carry an HMAC signature or a token (`VISITOR_ID_WEBHOOK_SECRET`).
   - **Social and newsletter engagement** comes in through CSV import. LinkedIn and Instagram prohibit scraping, so there is no browser automation.
2. **Company resolution** (`lib/agent/resolve.ts`) matches by domain only. Free-mail and social domains are ignored, people are de-duplicated by profile URL, and a name-only match is just a suggestion. Visitors stay *anonymous* or *uncertain* until a provider identifies them.
3. **Intent scoring** (`lib/agent/scoring.ts`) gives configurable points per signal, decays them with a half-life, caps each signal type at 3× its weight, and adds boosts for repeat visits, repeat social engagement and multiple people. Every point appears as a line in the explanation. Bands: High 70+, Medium 40–69, Low.
4. **High-intent trigger:** crossing the high threshold runs enrich → research → draft landing page → outreach drafts in the background (`lib/agent/actions.ts`). Nothing is sent or published automatically.
5. **Research** (`lib/agent/research.ts`): Claude reads up to 4 pages from the prospect's own site plus our signals. Output follows the spec's JSON shape and is validated before it's saved:
   - every figure must appear in a source;
   - sources must be pages we actually fetched;
   - the contact must be a known person or someone named on their site;
   - it must never say a named person visited our site.

   If Claude's output fails validation it gets one retry, then the rules-based version is used.
6. **Outreach** (`lib/agent/outreach.ts`) writes an email and a LinkedIn note. Both are checked for:
   - any mention of tracking or website visits;
   - figures not taken from the chosen case study;
   - other companies named;
   - hype;
   - addressing the wrong contact;
   - channel length.

   Approve is disabled while any check fails.
7. **Digest** (`/api/agent/cron`, daily) snapshots scores (for trends) and sends the top companies to Slack, and to email through Resend if configured.

**Demo data:** 16 fictional `.example` companies with their website, LinkedIn and newsletter history, plus a few past outcomes, each tagged **Demo**. Remove or reload them on the Install page. The Fernway demo website has the snippet installed, and its "Browsing as" bar (or a `?bia_company=domain` link) drives the **mock** identification provider.

**Optional env vars:** `VISITOR_ID_WEBHOOK_SECRET`, `CRON_SECRET`, `RESEND_API_KEY` (+ `DIGEST_FROM`), `SLACK_WEBHOOK_URL`, `ANTHROPIC_API_KEY`, `PUBLIC_BASE_URL`.

**Tests:** `npm run check-agent` covers:
- domain normalisation, anonymous visitors, de-duplication, the mock provider and the high-intent trigger;
- webhook mapping;
- CSV import, including name-only matches and bad rows;
- exclusions and demo data on/off;
- research validation;
- outreach checks;
- that insights never change weights on their own.

## How it works

| Piece | Where |
| --- | --- |
| Case study library and pricing. This is the only source of facts. | `lib/content.ts` |
| Intent scoring: pricing +25, case study read +15, story list +5, home +5 (max 10). High intent at 65. | `lib/scoring.ts` |
| Enrichment: fetches the homepage for an icon and description. Falls back to the favicon service and a cached profile. | `lib/enrich.ts` |
| AI writer (Claude, structured output) | `lib/ai-writer.ts` |
| Rules-based writer (no key, or safety net) | `lib/rules-writer.ts` |
| Fact-check guardrail | `lib/grounding.ts` |
| Orchestration: enrich → write → check → retry once with feedback → fall back → publish → notify | `lib/pipeline.ts` |
| Fixed page template. The AI only fills slots. | `app/for/[slug]/page.tsx` |
| Dashboard | `app/dashboard/page.tsx` |
| Sample visitors and backup pages | `lib/seed.ts` |

### How "never invent facts" is enforced

The writer only fills text slots: headline, subheadline, 3 pain points, and a "why this one" note per case study. Case study cards (client, metrics, quote) come straight from the library and are never AI-written. Every draft then has to pass `checkGrounding` before it can be published:

- Both case study ids exist in the library.
- Every figure in the copy appears in one of the two selected case studies.
- Pain points contain no figures. They are framed as likely challenges, not facts about the prospect.
- No other library client is named.
- No superlatives, guarantees or client-count claims.
- All copy fits the template's length limits.

If a Claude draft fails, the failed checks are sent back and it gets one retry. If it fails again, the rules writer is used. A page that fails the final check is never published. `npm run check-grounding` tests the backup pages and every rules-writer output, and confirms the check rejects invented figures, other clients' names and superlatives.

## Notes and limits

- The visit data is invented. Real visitor identification (RB2B, Clearbit Reveal), CRM sync and analytics are out of scope. The "Browsing as" cookie stands in for identification.
- The sample prospects are real companies so enrichment can fetch real homepages. Swap them in `lib/seed.ts` if you'd rather use made-up names. Fernway and its case study clients are fictional.
- Storage is Upstash Redis on Vercel and a JSON file in `data/` locally. Each store is one JSON document with a lock, which is fine for a demo but not for many tenants. Background work runs with `after()`. For production, use Postgres, auth, row-level security and a queue (see `docs/BUILD-PLAN.md`).
- Not built in this POC: login and multi-tenancy, live LinkedIn and Instagram API connections (they need app approval), and a live visitor-ID provider account. Those parts have adapters and are labelled pending in the app.
