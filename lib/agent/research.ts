import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiEnabled, MODEL } from "../ai-writer";
import { CASE_STUDIES } from "../content";
import { numbersIn } from "../grounding";
import { mapIndustry } from "../icp";
import { rankCaseStudies, rulesWrite } from "../rules-writer";
import { upsertPerson } from "./resolve";
import { icpFit, scoreCompany } from "./scoring";
import { audit, mutateAgent, readAgent } from "./store";
import type { AgentCompany, AgentDB, AgentPerson, Research } from "./types";

// AI research agent. Reads the prospect's own public pages (home, about, team) plus our
// internal signals, and writes the research JSON from the spec. Every output is validated:
// sources must be pages we actually fetched, figures must appear in a source, a recommended
// person must be someone we know or someone named on their site, and nobody is ever said
// to have visited our website unless a provider identified that person.

const BANNED = /\b(guarantee[sd]?|industry[- ]leading|world[- ]class|best[- ]in[- ]class|#\s?1)\b/i;
const PAGE_PATHS = ["/", "/about", "/about-us", "/company", "/team", "/leadership", "/our-team"];
const MAX_PAGE_CHARS = 5000;

export interface SourcePage {
  id: string;
  url: string;
  label: string;
  text: string;
}

const visible = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** Fetches up to 4 public pages from the company's own site (same host only). */
export async function fetchCompanyPages(domain: string): Promise<SourcePage[]> {
  if (domain.endsWith(".example")) return []; // sample companies are never fetched
  const pages: SourcePage[] = [];
  const seen = new Set<string>();
  for (const p of PAGE_PATHS) {
    if (pages.length >= 4) break;
    for (const base of [`https://${domain}`, `https://www.${domain}`]) {
      try {
        const res = await fetch(`${base}${p}`, {
          redirect: "follow",
          signal: AbortSignal.timeout(6000),
          headers: { "user-agent": "Mozilla/5.0 (compatible; BuyerIntentResearch/0.1)", accept: "text/html" },
        });
        if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) continue;
        const finalHost = new URL(res.url).hostname.replace(/^www\./, "");
        if (finalHost !== domain && !finalHost.endsWith(`.${domain}`)) break; // redirected off-site
        const html = await res.text();
        const text = visible(html).slice(0, MAX_PAGE_CHARS);
        const key = text.slice(0, 300);
        if (text.length < 200 || seen.has(key)) break;
        seen.add(key);
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim();
        pages.push({ id: `S${pages.length + 1}`, url: res.url, label: title?.slice(0, 80) || p, text });
        break;
      } catch {
        /* try next */
      }
    }
  }
  return pages;
}

function signalSummary(db: AgentDB, c: AgentCompany) {
  const s = scoreCompany(c, db.signals, db.people, db.settings);
  const fit = icpFit(c, db.people, db.settings);
  const people = db.people.filter((p) => p.companyId === c.id);
  const engagedIds = new Set(db.signals.filter((x) => x.companyId === c.id && x.personId).map((x) => x.personId));
  // Person-level website visits only exist if a provider identified the person.
  const personVisits = new Set(db.signals.filter((x) => x.companyId === c.id && x.personId && (x.source === "website" || x.source === "visitor-id")).map((x) => x.personId));
  const text = [
    `Intent score ${s.score} (${s.category}).`,
    ...s.explanation.map((l) => `- ${l}`),
    `ICP fit ${fit.score}/100: ${fit.lines.map((l) => `${l.label} ${l.points}/${l.max} (${l.detail})`).join("; ")}.`,
    `Website activity is identified at company level${personVisits.size ? ", except for people listed as identified visitors" : ""}.`,
  ].join("\n");
  return { score: s, fit, people, engagedIds, personVisits, text };
}

const SYSTEM = (business: AgentDB["settings"]["business"]) => `You are a B2B sales research analyst for ${business.name} (${business.product}). ${business.valueProp}

You research one prospect company that is showing buying intent, and write structured research for a sales rep. A validator checks your output; anything that breaks a rule is rejected.

Rules:
1. Facts about the company come ONLY from the numbered source pages. If the sources say little, say little. Never invent size, revenue, tools, news or plans. Any figure you write must appear in a source page or in our internal signals.
2. research_sources lists only source ids you actually used (S1, S2, ... or INTERNAL for our own signals).
3. likely_pain_points are hypotheses for a company like this, framed as "likely" or "may". No figures.
4. recommended_person: prefer someone from known_people (people already engaging with us), favouring talent acquisition, people and HR decision-makers. Otherwise you may pick a leader named on a source page (basis team_page) with lower confidence. If nobody fits, set name to "" and basis to none.
5. why_now explains the timing from our internal signals only. Website visits are known at COMPANY level: never say a named person visited our website, pricing page or any page, unless that person is listed in identified_visitors.
6. No hype, no superlatives, no exclamation marks, no em dashes.`;

const PERSON_BASIS = ["engaged_with_us", "team_page", "none"] as const;

function buildOutput(sourceIds: [string, ...string[]]) {
  return z.object({
    company_summary: z.string().describe("2-3 sentences, max 400 characters"),
    industry: z.string(),
    likely_pain_points: z.array(z.string().describe("Max 160 characters")).describe("Exactly 3"),
    business_opportunities: z.array(z.string().describe("Max 200 characters")).describe("2 or 3 ways our product could help"),
    recommended_person: z.object({
      known_person_id: z.string().describe("id from known_people, or empty"),
      name: z.string(),
      designation: z.string(),
      profile_url: z.string().describe("Only a URL given in known_people or a source page, else empty"),
      confidence: z.enum(["high", "medium", "low"]),
      basis: z.enum(PERSON_BASIS),
    }),
    why_now: z.string().describe("1-2 sentences, max 300 characters"),
    recommended_case_study: z.enum(CASE_STUDIES.map((c) => c.id) as [string, ...string[]]),
    priority: z.enum(["high", "medium", "low"]),
    research_sources: z.array(z.enum(sourceIds)),
  });
}
type Draft = z.infer<ReturnType<typeof buildOutput>>;

export function validateResearch(d: Draft, ctx: { sources: SourcePage[]; internalText: string; people: AgentPerson[]; identifiedVisitorIds: Set<string | null>; otherCompanyNames: string[] }): string[] {
  const issues: string[] = [];
  const corpus = `${ctx.sources.map((s) => s.text).join(" ")} ${ctx.internalText}`;
  const corpusNums = new Set(numbersIn(corpus));
  const factual = `${d.company_summary} ${d.business_opportunities.join(" ")}`;
  const badNums = numbersIn(factual).filter((n) => !corpusNums.has(n));
  if (badNums.length) issues.push(`Figures not found in any source: ${badNums.join(", ")}`);
  const whyBad = numbersIn(d.why_now).filter((n) => !numbersIn(ctx.internalText).includes(n));
  if (whyBad.length) issues.push(`why_now figures not in our signals: ${whyBad.join(", ")}`);
  if (d.likely_pain_points.length !== 3) issues.push("Expected exactly 3 pain points");
  if (d.likely_pain_points.some((p) => numbersIn(p).length)) issues.push("Pain points must not contain figures");

  const rp = d.recommended_person;
  if (rp.basis === "engaged_with_us") {
    const p = ctx.people.find((x) => x.id === rp.known_person_id);
    if (!p) issues.push("Recommended person is not one of the known people");
    else if (p.name !== rp.name) issues.push("Recommended person's name does not match the known person");
  } else if (rp.basis === "team_page") {
    if (!rp.name || !ctx.sources.some((s) => s.text.toLowerCase().includes(rp.name.toLowerCase()))) issues.push("Recommended person is not named on any source page");
  } else if (rp.name) issues.push("basis none must have an empty name");
  if (rp.profile_url && !`${corpus} ${ctx.people.map((p) => p.profileUrl ?? "").join(" ")}`.includes(rp.profile_url)) issues.push("Profile URL does not come from a source");

  // never claim a named person visited the site unless the provider identified them
  for (const p of ctx.people) {
    const first = p.name.split(" ")[0];
    const re = new RegExp(`\\b(${p.name}|${first})\\b[^.]{0,60}\\b(visit|viewed|browsed|looked at|checked)`, "i");
    if (re.test(d.why_now) && !ctx.identifiedVisitorIds.has(p.id)) issues.push(`why_now says ${p.name} visited, but visits are company-level only`);
  }
  const all = `${factual} ${d.why_now} ${d.likely_pain_points.join(" ")}`;
  const named = ctx.otherCompanyNames.filter((n) => n.length > 3 && new RegExp(`\\b${n.replace(/[^\w\s&]/g, "")}\\b`, "i").test(all));
  if (named.length) issues.push(`Names another prospect: ${named.join(", ")}`);
  if (BANNED.test(all)) issues.push("Contains unsupported marketing claims");
  if (d.company_summary.length > 450 || d.why_now.length > 340) issues.push("Too long");
  return issues;
}

function rulesResearch(db: AgentDB, c: AgentCompany, sources: SourcePage[], ctx: ReturnType<typeof signalSummary>): Omit<Research, "researchedAt" | "attempts" | "by"> {
  const industry = mapIndustry(c.industry ?? "");
  const copy = rulesWrite({ companyName: c.name, industry, description: c.description ?? "", caseStudiesRead: [] });
  const engaged = ctx.people.filter((p) => ctx.engagedIds.has(p.id));
  const pick =
    engaged.find((p) => db.settings.icp.roles.some((r) => r.trim() && p.title.toLowerCase().includes(r.toLowerCase()))) ?? engaged[0];
  return {
    companyId: c.id,
    company_summary: c.description ?? sources[0]?.text.slice(0, 200) ?? `${c.name} (${c.domain}).`,
    industry: c.industry ?? industry,
    likely_pain_points: copy.painPoints.map((p) => `${p.title}: ${p.detail}`),
    business_opportunities: [`Show how ${db.settings.business.name} handles this for a ${industry === "Other" ? "similar" : industry.toLowerCase()} business.`],
    recommended_person: pick ? { personId: pick.id, name: pick.name, designation: pick.title, profile_url: pick.profileUrl ?? "", confidence: "medium", basis: "engaged with us" } : null,
    why_now: ctx.score.explanation.slice(0, 3).join("; ") || "Recent engagement.",
    recommended_case_study: rankCaseStudies(industry, [], c.description ?? "")[0].id,
    priority: ctx.score.category === "High" ? "high" : ctx.score.category === "Medium" ? "medium" : "low",
    research_sources: [...sources.slice(0, 1).map((s) => ({ id: s.id, url: s.url, label: s.label })), { id: "INTERNAL", url: "", label: "Our website, social and newsletter signals" }],
  };
}

const running = new Set<string>();

export async function runResearch(companyId: string): Promise<Research | undefined> {
  if (running.has(companyId)) return;
  running.add(companyId);
  try {
    const db = await readAgent();
    const c = db.companies.find((x) => x.id === companyId);
    if (!c) return;
    const sources = await fetchCompanyPages(c.domain);
    const ctx = signalSummary(db, c);
    const otherCompanyNames = db.companies.filter((x) => x.id !== c.id).map((x) => x.name);
    let research: Research | undefined;
    let issues: string[] = [];
    let attempts = 0;

    if (aiEnabled()) {
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), authToken: null, baseURL: "https://api.anthropic.com" });
      const ids = ["INTERNAL", ...sources.map((s) => s.id)] as [string, ...string[]];
      const Output = buildOutput(ids);
      for (attempts = 1; attempts <= 2 && !research; attempts++) {
        try {
          const user = [
            `<prospect>\nName: ${c.name}\nDomain: ${c.domain}\nKnown industry: ${c.industry ?? "unknown"}\nKnown size: ${c.employees ?? "unknown"}\nKnown location: ${c.location ?? "unknown"}\nKnown description: ${c.description ?? "none"}\n</prospect>`,
            sources.length
              ? `<source_pages>\n${sources.map((s) => `<page id="${s.id}" url="${s.url}">\n${s.text}\n</page>`).join("\n")}\n</source_pages>`
              : "<source_pages>None could be fetched. Use only the known description above and INTERNAL.</source_pages>",
            `<internal_signals id="INTERNAL">\n${ctx.text}\n</internal_signals>`,
            `<known_people>\n${JSON.stringify(ctx.people.map((p) => ({ id: p.id, name: p.name, title: p.title, profile_url: p.profileUrl ?? "", engaged_with_us: ctx.engagedIds.has(p.id) })))}\n</known_people>`,
            `<identified_visitors>${JSON.stringify([...ctx.personVisits])}</identified_visitors>`,
            `<our_icp>Industries: ${db.settings.icp.industries.join(", ")}. Size ${db.settings.icp.sizeMin}-${db.settings.icp.sizeMax}. Roles: ${db.settings.icp.roles.join(", ")}.</our_icp>`,
            `<case_studies>\n${CASE_STUDIES.map((x) => `- ${x.id}: ${x.client} (${x.industry}): ${x.tags.join(", ")}`).join("\n")}\n</case_studies>`,
            issues.length ? `<validator_feedback>Your previous answer was rejected. Fix: \n- ${issues.join("\n- ")}</validator_feedback>` : "",
          ]
            .filter(Boolean)
            .join("\n\n");
          const res = await client.beta.messages.parse({
            model: MODEL,
            max_tokens: 8000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system: SYSTEM(db.settings.business),
            output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
            messages: [{ role: "user", content: user }],
          });
          if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
          const d = res.parsed_output;
          if (!d) throw new Error("No structured output returned.");
          issues = validateResearch(d, { sources, internalText: ctx.text, people: ctx.people, identifiedVisitorIds: ctx.personVisits, otherCompanyNames });
          if (!issues.length) {
            const rp = d.recommended_person;
            research = {
              companyId: c.id,
              by: "claude",
              model: res.model,
              attempts,
              company_summary: d.company_summary,
              industry: d.industry,
              likely_pain_points: d.likely_pain_points,
              business_opportunities: d.business_opportunities,
              recommended_person: rp.basis === "none" ? null : { personId: rp.known_person_id || undefined, name: rp.name, designation: rp.designation, profile_url: rp.profile_url, confidence: rp.confidence, basis: rp.basis === "team_page" ? "named on their website" : "engaged with us" },
              why_now: d.why_now,
              recommended_case_study: d.recommended_case_study,
              priority: d.priority,
              research_sources: d.research_sources.map((id) => (id === "INTERNAL" ? { id, url: "", label: "Our website, social and newsletter signals" } : { id, url: sources.find((s) => s.id === id)!.url, label: sources.find((s) => s.id === id)!.label })),
              researchedAt: new Date().toISOString(),
            };
          }
        } catch (err) {
          issues = [`AI error: ${(err as Error).message.slice(0, 160)}`];
          break;
        }
      }
    }
    if (!research) {
      research = { ...rulesResearch(db, c, sources, ctx), by: "rules", attempts, issues: issues.length ? issues : undefined, researchedAt: new Date().toISOString() };
    }

    const final = research;
    await mutateAgent((d) => {
      d.research = d.research.filter((r) => r.companyId !== companyId);
      // a leader found on their own team page becomes a (low-confidence) person record
      const rp = final.recommended_person;
      if (rp && !rp.personId && rp.basis === "named on their website") {
        const p = upsertPerson(d, { name: rp.name, title: rp.designation, profileUrl: rp.profile_url || undefined, companyId, source: "their website (team page)", confidence: 0.5 });
        rp.personId = p.id;
      }
      d.research.push(final);
      const co = d.companies.find((x) => x.id === companyId);
      // only keep facts that came from the company's own pages
      const fromSite = final.research_sources.some((x) => x.id !== "INTERNAL");
      if (co && fromSite && !co.description && final.company_summary) co.description = final.company_summary;
      if (co && fromSite && !co.industry && final.industry && !/unknown/i.test(final.industry)) co.industry = final.industry;
      audit(d, "research", `${c.name}: research by ${final.by}${final.issues ? ` (fallback: ${final.issues[0]})` : ""}`);
    });
    return final;
  } finally {
    running.delete(companyId);
  }
}
