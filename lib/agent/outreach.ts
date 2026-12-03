import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiEnabled, MODEL } from "../ai-writer";
import { BRAND, CASE_STUDIES, caseStudyById } from "../content";
import { caseStudyText, numbersIn } from "../grounding";
import { newAgentId } from "./resolve";
import { audit, mutateAgent, readAgent } from "./store";
import type { AgentCompany, AgentDB, Outreach, Research } from "./types";

// Outreach drafts (email + LinkedIn message). Drafts only: nothing is ever sent from here.
// Checks: no mention of tracking or website visits, figures only from the chosen case
// study, no other prospect or client named, no hype, and the greeting uses the right person.

const SURVEILLANCE = /\b(visit(ed|ing|s)? (our|the) (site|website|pricing|page)|on our (web)?site|noticed (you|your team)|saw (that )?(you|your team)|your team (viewed|looked|checked|has been)|track(ed|ing)|we can see|our analytics|ip address|browsing)\b/i;
const HYPE = /\b(guarantee[sd]?|industry[- ]leading|world[- ]class|best[- ]in[- ]class|revolutionary|game[- ]chang|#\s?1|synerg)/i;
const LINKEDIN_MAX = 300; // LinkedIn connection-note limit

export interface OutreachCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export function checkOutreach(
  text: { subject?: string; body: string },
  ctx: { caseStudyId: string; contactName?: string; otherNames: string[]; companyName: string; kind: "email" | "linkedin"; pageUrl?: string },
): OutreachCheck[] {
  const all = `${text.subject ?? ""}\n${text.body}`;
  const cs = caseStudyById(ctx.caseStudyId);
  const allowed = new Set([...(cs ? numbersIn(caseStudyText(cs)) : []), ...numbersIn(ctx.companyName), ...numbersIn(ctx.pageUrl ?? ""), "20"]); // 20 = our 20-minute call
  const badNums = numbersIn(all).filter((n) => !allowed.has(n));
  const otherClients = CASE_STUDIES.filter((x) => x.id !== ctx.caseStudyId).map((x) => x.client);
  const named = [...otherClients, ...ctx.otherNames].filter((n) => n.length > 3 && new RegExp(`\\b${n.split(" ")[0].replace(/[^\w]/g, "")}\\b`, "i").test(all) && !new RegExp(`\\b${n.split(" ")[0].replace(/[^\w]/g, "")}\\b`, "i").test(ctx.companyName));
  const surveillance = all.match(SURVEILLANCE)?.[0];
  const hype = all.match(HYPE)?.[0];
  const first = ctx.contactName?.split(" ")[0];
  const greetRaw = all.match(/^\s*(hi|hello|dear|hey)\s+([A-Za-z][\w'-]+)/im)?.[2];
  const greeting = greetRaw && !/^(there|team|all|everyone)$/i.test(greetRaw) ? greetRaw : undefined;
  return [
    { label: "No mention of tracking or website visits", ok: !surveillance, detail: surveillance ? `Found "${surveillance}"` : "Clean" },
    { label: "Figures come from the chosen case study", ok: badNums.length === 0, detail: badNums.length ? `Unsourced: ${badNums.join(", ")}` : cs ? `Source: ${cs.client}` : "No figures" },
    { label: "No other companies named", ok: named.length === 0, detail: named.length ? named.join(", ") : "Only the prospect and the chosen story" },
    { label: "No hype or unverifiable claims", ok: !hype, detail: hype ? `Found "${hype}"` : "Clean" },
    { label: "Addressed to the recommended contact", ok: !greeting || !first || greeting.toLowerCase() === first.toLowerCase(), detail: greeting ? `Greets ${greeting}` : "No named greeting" },
    {
      label: "Fits the channel",
      ok: ctx.kind === "linkedin" ? text.body.length <= LINKEDIN_MAX : text.body.length <= 1400 && (text.subject ?? "").length <= 80,
      detail: ctx.kind === "linkedin" ? `${text.body.length}/${LINKEDIN_MAX} characters` : `${text.body.length} characters, subject ${(text.subject ?? "").length}/80`,
    },
  ];
}

const SYSTEM = (b: AgentDB["settings"]["business"]) => `You draft outreach for a sales rep at ${b.name} (${b.product}). ${b.valueProp}

You write one short email and one LinkedIn connection note to one person at a prospect company. A human reviews every draft before anything is sent. A validator rejects drafts that break these rules:
1. Never mention tracking, website visits, pages viewed, analytics or how we know they are interested. Write as a relevant, well-timed introduction.
2. Do not claim knowledge you do not have: no invented relationships, conversations, mutual contacts, news or internal details. Pain points are framed as common for companies like theirs.
3. The only figures allowed are copied exactly from the one case study provided. No other numbers except "20-minute call".
4. Name only the prospect company and the case study client. No other companies.
5. Natural, plain, human. No hype, no superlatives, no exclamation marks, no em dashes. Email body under 150 words. LinkedIn note under 280 characters.
6. Greet the contact by first name. Sign off as ${BRAND.salesContact.name}.
7. If a personalised page URL is given, include it once in the email as the place to see more.`;

const Output = z.object({
  email: z.object({ subject: z.string().describe("Max 70 characters"), body: z.string().describe("Greeting, opening, business context, value, case study, call to action, sign-off") }),
  linkedin_message: z.string().describe("Max 280 characters"),
});

function rulesDrafts(c: AgentCompany, r: Research | undefined, contact: { name: string; title: string } | undefined, pageUrl?: string) {
  const cs = caseStudyById(r?.recommended_case_study ?? "") ?? CASE_STUDIES[0];
  const first = contact?.name.split(" ")[0];
  const metric = cs.results[0];
  const pain = r?.likely_pain_points[0]?.split(":")[0]?.toLowerCase() ?? "filling open roles";
  const body = [
    `Hi ${first ?? "there"},`,
    "",
    `I work with talent acquisition teams at companies like ${c.name}, where ${pain} tends to take more time than it should.`,
    "",
    `${cs.client} had a similar setup and got to ${metric.value} ${metric.label} with ${BRAND.name}.`,
    pageUrl ? `\nI put together a short page with the details for ${c.name}: ${pageUrl}\n` : "",
    `Would a 20-minute call next week be useful to see if the same approach fits?`,
    "",
    `${BRAND.salesContact.name}`,
    `${BRAND.salesContact.title}, ${BRAND.name}`,
  ]
    .filter((x) => x !== "")
    .join("\n");
  return {
    email: { subject: `${cs.client}'s approach to ${pain}`.slice(0, 70), body },
    linkedin_message: `Hi ${first ?? "there"}, I help talent teams at companies like ${c.name} with ${pain}. ${cs.client} got to ${metric.value} ${metric.label}. Happy to share how, if useful.`.slice(0, 280),
  };
}

export async function generateOutreach(companyId: string, opts: { landingPageUrl?: string; landingPageSlug?: string } = {}) {
  const db = await readAgent();
  const c = db.companies.find((x) => x.id === companyId);
  if (!c) throw new Error("Unknown company");
  const research = db.research.find((x) => x.companyId === companyId);
  const contactPerson = research?.recommended_person?.personId ? db.people.find((p) => p.id === research.recommended_person!.personId) : undefined;
  const contact = contactPerson ?? (research?.recommended_person ? { name: research.recommended_person.name, title: research.recommended_person.designation } : undefined);
  const caseStudyId = research?.recommended_case_study ?? CASE_STUDIES[0].id;
  const cs = caseStudyById(caseStudyId)!;
  const otherNames = db.companies.filter((x) => x.id !== c.id).map((x) => x.name);
  const ctx = (kind: "email" | "linkedin") => ({ caseStudyId, contactName: contact?.name, otherNames, companyName: c.name, kind, pageUrl: opts.landingPageUrl });

  let drafts: { email: { subject: string; body: string }; linkedin_message: string } | undefined;
  let by: "claude" | "rules" = "rules";
  let feedback: string[] = [];
  if (aiEnabled()) {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), authToken: null, baseURL: "https://api.anthropic.com" });
    for (let attempt = 1; attempt <= 2 && !drafts; attempt++) {
      try {
        const res = await client.beta.messages.parse({
          model: MODEL,
          max_tokens: 4000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: SYSTEM(db.settings.business),
          output_config: { effort: "low", format: betaZodOutputFormat(Output) },
          messages: [
            {
              role: "user",
              content: [
                `<prospect>${c.name} (${c.domain}). ${research?.company_summary ?? c.description ?? ""}</prospect>`,
                `<contact>${contact ? `${contact.name}, ${contact.title}` : "Unknown: greet with 'Hi there'"}</contact>`,
                `<research>Likely pain points: ${research?.likely_pain_points.join(" | ") ?? "unknown"}\nOpportunities: ${research?.business_opportunities.join(" | ") ?? ""}</research>`,
                `<case_study>\n${caseStudyText(cs)}\n</case_study>`,
                opts.landingPageUrl ? `<personalised_page_url>${opts.landingPageUrl}</personalised_page_url>` : "",
                feedback.length ? `<validator_feedback>Previous draft rejected. Fix:\n- ${feedback.join("\n- ")}</validator_feedback>` : "",
              ]
                .filter(Boolean)
                .join("\n\n"),
            },
          ],
        });
        const d = res.parsed_output;
        if (!d) throw new Error("No structured output returned.");
        const failed = [...checkOutreach(d.email, ctx("email")), ...checkOutreach({ body: d.linkedin_message }, ctx("linkedin"))].filter((x) => !x.ok);
        if (failed.length) feedback = failed.map((f) => `${f.label}: ${f.detail}`);
        else {
          drafts = d;
          by = "claude";
        }
      } catch (err) {
        feedback = [`AI error: ${(err as Error).message.slice(0, 120)}`];
        break;
      }
    }
  }
  if (!drafts) drafts = rulesDrafts(c, research, contact, opts.landingPageUrl);

  const now = new Date().toISOString();
  const make = (kind: "email" | "linkedin"): Outreach => {
    const text = kind === "email" ? drafts!.email : { body: drafts!.linkedin_message };
    return {
      id: newAgentId("out"),
      companyId,
      personId: contactPerson?.id,
      kind,
      subject: kind === "email" ? drafts!.email.subject : undefined,
      body: text.body,
      by,
      checks: checkOutreach(text, ctx(kind)),
      status: "draft",
      landingPageSlug: opts.landingPageSlug,
      createdAt: now,
      updatedAt: now,
    };
  };
  const email = make("email");
  const li = make("linkedin");
  await mutateAgent((d) => {
    // replace earlier undecided drafts for this company
    d.outreach = d.outreach.filter((o) => !(o.companyId === companyId && o.status === "draft"));
    d.outreach.push(email, li);
    audit(d, "outreach_drafted", `${c.name}: email + LinkedIn drafts by ${by}${by === "rules" && feedback.length ? ` (fallback: ${feedback[0]})` : ""}`);
  });
  return { email, linkedin: li };
}
