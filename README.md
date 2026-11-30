# Personalised landing pages for high-intent visitors (POC)

A working demo of the full loop. A B2B company's website spots visitors who are close to buying. When a company crosses the intent threshold, the app builds a landing page for that company, checks every claim on it against the case study library, and alerts the owner, who sends the link to the prospect.

The demo business is **Fernway**, a fictional accounts payable automation company. Its site has a home page, pricing, and 5 case studies covering manufacturing, healthcare, retail, logistics and software.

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
- Storage is a JSON file (`data/db.json`), fine for a single-process demo. Pages are generated in-process with `after()`. For production, use a database and a queue.
