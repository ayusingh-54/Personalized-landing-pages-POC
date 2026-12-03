import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { BRAND, CASE_STUDIES, INDUSTRIES } from "./content";
import type { Enrichment, PageContent } from "./types";

export const MODEL = "claude-opus-5-5";

// Only an explicitly configured key (e.g. in .env.local) turns the AI writer on. Other
// Anthropic credentials or base URLs present in the shell are deliberately ignored.
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY?.trim();

const CASE_IDS = CASE_STUDIES.map((c) => c.id) as [string, ...string[]];

const Output = z.object({
  industry: z.enum([...INDUSTRIES, "Other"]),
  company_summary: z.string().describe("One sentence on what the prospect does, based only on their homepage text."),
  case_study_ids: z.array(z.enum(CASE_IDS)).describe("Exactly 2 distinct ids, best fit first."),
  selection_reason: z.string().describe("One or two sentences for our sales team on why these two were picked."),
  headline: z.string().describe("Max 90 characters. Addresses the prospect by name."),
  subheadline: z.string().describe("Max 240 characters."),
  pain_points: z
    .array(z.object({ title: z.string().describe("Max 60 characters"), detail: z.string().describe("Max 200 characters") }))
    .describe("Exactly 3 likely pain points. No figures."),
  case_study_notes: z
    .array(z.object({ id: z.enum(CASE_IDS), why_relevant: z.string().describe("Max 200 characters") }))
    .describe("One note per selected case study, same order as case_study_ids."),
});

const SYSTEM = `You write personalised landing page copy for ${BRAND.name}, a B2B hiring platform for talent acquisition teams (${BRAND.oneLiner}).

You fill slots in a fixed page template for one prospect company that has shown buying intent on our website. The page will be sent by a salesperson to that prospect.

Hard rules (a validator rejects the page if any is broken):
1. Facts come ONLY from the case study library provided. Never invent clients, customers, numbers, percentages, timeframes, awards, integrations or claims.
2. Any figure in the headline, subheadline or case study notes must be copied exactly as it appears in one of the two case studies you selected. Do not convert, round, combine or extrapolate figures (no "5x faster" if the library doesn't say it).
3. Pain points are hypotheses about the prospect, not facts. Write them as likely challenges for a company like theirs. Use no figures in pain points and do not claim to know anything about their internal operations.
4. Only name clients from the two selected case studies. Never name other companies besides the prospect.
5. No superlatives or unverifiable claims ("industry-leading", "#1", "guaranteed", "trusted by thousands").
6. Plain, confident, specific language. No hype, no exclamation marks, no em dashes.

Picking case studies: prefer the prospect's industry, then case studies they already read on our site, then the closest operational fit. Always pick exactly 2.`;

export interface WriterInput {
  enrichment: Enrichment;
  caseStudiesRead: string[];
  pagesViewed: string[];
  feedback?: string[];
}

export async function aiWrite(input: WriterInput): Promise<{ content: PageContent; model: string }> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), authToken: null, baseURL: "https://api.anthropic.com" });
  const e = input.enrichment;
  const user = [
    `<case_study_library>\n${JSON.stringify(CASE_STUDIES.map(({ accent, ...cs }) => cs), null, 2)}\n</case_study_library>`,
    `<prospect>\nName: ${e.name}\nDomain: ${e.domain}\nHomepage title: ${e.homepageTitle ?? "(unavailable)"}\nHomepage description: ${e.description}\nHomepage text excerpt: ${e.homepageExcerpt ?? "(unavailable)"}\n</prospect>`,
    `<behaviour_on_our_site>\nPages viewed: ${input.pagesViewed.join("; ")}\nCase studies read: ${input.caseStudiesRead.join(", ") || "none"}\n</behaviour_on_our_site>`,
    input.feedback?.length
      ? `<validator_feedback>\nYour previous draft was rejected for these reasons. Fix every one:\n- ${input.feedback.join("\n- ")}\n</validator_feedback>`
      : "",
    "Write the page copy now.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
    messages: [{ role: "user", content: user }],
  });

  if (response.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (response.stop_reason === "max_tokens") throw new Error("The model ran out of output tokens.");
  const out = response.parsed_output;
  if (!out) throw new Error("The model returned no structured output.");

  const notes = new Map(out.case_study_notes.map((n) => [n.id, n.why_relevant]));
  return {
    model: response.model,
    content: {
      industry: out.industry,
      companySummary: out.company_summary,
      headline: out.headline.trim(),
      subheadline: out.subheadline.trim(),
      painPoints: out.pain_points.map((p) => ({ title: p.title.trim(), detail: p.detail.trim() })),
      caseStudies: out.case_study_ids.slice(0, 3).map((id) => ({ id, whyRelevant: (notes.get(id) ?? "").trim() })),
      selectionReason: out.selection_reason.trim(),
    },
  };
}
