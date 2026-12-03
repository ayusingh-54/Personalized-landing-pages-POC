import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiEnabled, MODEL } from "./ai-writer";
import { allowedNumbers, rulesSummary, type Candidate, type Excluded } from "./buyers";
import { BRAND, CASE_STUDIES } from "./content";
import { numbersIn } from "./grounding";
import { ICP_EXCLUSIONS, ICP_SUMMARY } from "./icp";

// The "analyst" step: Claude reads the scored evidence for the top companies and
// writes, per company, why they look like a buyer, who to contact, which story to
// lead with and the next step. Every note is fact-checked against that company's
// evidence before it is shown; anything that fails falls back to a rules note.

export interface BuyerNote {
  firmId: string;
  summary: string;
  nextStep: string;
  contactId: string;
  leadCaseStudy: string;
  by: "claude" | "rules";
  issues?: string[];
}

const SYSTEM = `You are a B2B sales analyst for ${BRAND.name} (${BRAND.oneLiner})

You receive companies that engaged with our newsletter, LinkedIn posts and website, already scored against our ideal customer profile (ICP). For each company write a short note for a sales rep.

Rules (a validator rejects notes that break them):
1. Use ONLY the evidence given for that company. Every number you write must appear in that company's evidence. Do not estimate, total up, or invent numbers, dates, budgets, tools or intentions.
2. Never name another company from the list inside a note.
3. recommended_contact_id must be one of that company's people. Prefer a talent acquisition, people or HR decision-maker; pick someone else only if the evidence clearly makes them the better first contact.
4. lead_case_study is the customer story to lead with: same industry first, otherwise the closest operational fit.
5. summary: 1-2 sentences on why this company looks like a buyer now (or why not yet). next_step: one concrete action for the rep.
6. No hype, no exclamation marks, no em dashes.
7. brief: 2-3 sentences for the sales lead on where to focus this week, naming only companies from the list.`;

const MAX_SUMMARY = 280;
const MAX_STEP = 160;

export async function writeBuyerNotes(candidates: Candidate[], excluded: Excluded[]): Promise<{ notes: BuyerNote[]; brief: string; by: "claude" | "rules"; model?: string; error?: string }> {
  const focus = candidates.filter((c) => c.tier !== "Poor fit").slice(0, 10);
  const rules = (): BuyerNote[] => candidates.map((c) => ({ firmId: c.firmId, ...rulesSummary(c), leadCaseStudy: c.leadCaseStudy, by: "rules" as const }));
  const hot = candidates.filter((c) => c.tier === "Hot");
  const rulesBrief = hot.length
    ? `Focus on ${hot.map((c) => c.name).join(", ")}: strong ICP fit with recent engagement from several people. ${excluded.length} engaged accounts were excluded as competitors, partners, customers or individuals.`
    : "No hot buyers this week; keep nurturing the warm accounts.";

  if (!aiEnabled() || !focus.length) return { notes: rules(), brief: rulesBrief, by: "rules" };

  const ids = focus.map((c) => c.firmId) as [string, ...string[]];
  const contactIds = focus.flatMap((c) => c.engagement.people.map((x) => x.id)) as [string, ...string[]];
  const caseIds = CASE_STUDIES.map((c) => c.id) as [string, ...string[]];
  const Output = z.object({
    brief: z.string(),
    buyers: z.array(
      z.object({
        company_id: z.enum(ids),
        summary: z.string().describe(`Max ${MAX_SUMMARY} characters`),
        recommended_contact_id: z.enum(contactIds),
        lead_case_study: z.enum(caseIds),
        next_step: z.string().describe(`Max ${MAX_STEP} characters`),
      }),
    ),
  });

  const evidence = focus.map((c) => ({
    company_id: c.firmId,
    name: c.name,
    tier: c.tier,
    buyer_score: c.buyerScore,
    icp_fit: { score: c.fit.score, criteria: c.fit.criteria.map((k) => `${k.label}: ${k.points}/${k.max} (${k.detail})`) },
    engagement: { score: c.engagement.score, channels: c.engagement.channels, counts: c.engagement.counts, pricing_link_clicks: c.engagement.pricingClicks, last_active_days_ago: c.engagement.lastActiveDays },
    signals: c.signals,
    people: c.engagement.people.map((x) => ({ id: x.id, name: x.name, title: x.title, persona: x.persona, actions: x.actions })),
    about: c.description,
    employees: c.employees,
    region: c.region,
    ats: c.ats,
  }));

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), authToken: null, baseURL: "https://api.anthropic.com" });
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
      messages: [
        {
          role: "user",
          content: [
            `<icp>\n${ICP_SUMMARY.map((x) => `- ${x.label} (${x.points} pts): ${x.value}`).join("\n")}\nExcluded: ${ICP_EXCLUSIONS.join(", ")}\n</icp>`,
            `<case_studies>\n${CASE_STUDIES.map((c) => `- ${c.id}: ${c.client} (${c.industry}) ${c.tags.join(", ")}`).join("\n")}\n</case_studies>`,
            `<companies>\n${JSON.stringify(evidence, null, 1)}\n</companies>`,
            "Write one note per company, in the same order, plus the brief.",
          ].join("\n\n"),
        },
      ],
    });
    if (response.stop_reason === "refusal") throw new Error("The model declined this request.");
    const out = response.parsed_output;
    if (!out) throw new Error("No structured output returned.");

    const allNames = [...candidates.map((c) => c.name), ...excluded.map((x) => x.name.split(" (")[0])];
    const notes: BuyerNote[] = candidates.map((c) => {
      const fallback: BuyerNote = { firmId: c.firmId, ...rulesSummary(c), leadCaseStudy: c.leadCaseStudy, by: "rules" };
      const draft = out.buyers.find((b) => b.company_id === c.firmId);
      if (!draft) return fallback;
      const clean = (t: string) => t.replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\s+/g, " ").trim(); // drop stray HTML tags
      draft.summary = clean(draft.summary);
      draft.next_step = clean(draft.next_step);
      const issues = checkNote(c, draft, allNames);
      return issues.length
        ? { ...fallback, issues }
        : { firmId: c.firmId, summary: draft.summary.trim(), nextStep: draft.next_step.trim(), contactId: draft.recommended_contact_id, leadCaseStudy: draft.lead_case_study, by: "claude" };
    });

    // brief: may only name listed companies and use numbers found in the evidence
    const allowedAll = new Set(focus.flatMap((c) => [...allowedNumbers(c)]));
    [candidates.length, excluded.length, hot.length, candidates.filter((c) => c.tier === "Warm").length].forEach((n) => allowedAll.add(String(n)));
    const briefBad = numbersIn(out.brief).filter((n) => !allowedAll.has(n));
    return { notes, brief: briefBad.length ? rulesBrief : out.brief.trim(), by: "claude", model: response.model };
  } catch (err) {
    return { notes: rules(), brief: rulesBrief, by: "rules", error: (err as Error).message.slice(0, 200) };
  }
}

export function checkNote(
  c: Candidate,
  d: { summary: string; next_step: string; recommended_contact_id: string; lead_case_study: string },
  allNames: string[],
): string[] {
  const issues: string[] = [];
  if (!c.engagement.people.some((x) => x.id === d.recommended_contact_id)) issues.push("Contact is not one of this company's people");
  if (!CASE_STUDIES.some((cs) => cs.id === d.lead_case_study)) issues.push("Unknown case study");
  const allowed = allowedNumbers(c);
  allowed.add("20"); // our own offer: the 20-minute call on every landing page
  const bad = numbersIn(`${d.summary} ${d.next_step}`).filter((n) => !allowed.has(n));
  if (bad.length) issues.push(`Numbers not in the evidence: ${bad.join(", ")}`);
  const text = `${d.summary} ${d.next_step}`;
  // case study clients (e.g. Kitebase) may be named as the story to lead with
  const storyClients = new Set(CASE_STUDIES.map((cs) => cs.client));
  const others = allNames.filter((n) => n !== c.name && !storyClients.has(n) && new RegExp(`\\b${n.split(" ")[0].replace(/[^\w]/g, "")}\\b`, "i").test(text));
  if (others.length) issues.push(`Names another company: ${others.join(", ")}`);
  if (/[<>]/.test(text)) issues.push("Contains markup");
  if (d.summary.length > MAX_SUMMARY || d.next_step.length > MAX_STEP) issues.push("Too long for the card");
  return issues;
}
