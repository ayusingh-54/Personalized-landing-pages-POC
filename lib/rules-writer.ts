import { CASE_STUDIES, type CaseStudy, type Industry, type IndustryOrOther } from "./content";
import type { PageContent } from "./types";

// Deterministic writer used when no ANTHROPIC_API_KEY is set, or as the safety net
// when the AI draft fails the grounding check twice. It only recombines library facts.

const COPY: Record<Industry | "Other", { headline: string; sub: string; pains: [string, string][] }> = {
  Manufacturing: {
    headline: "{c}: fill skilled roles across every plant, faster",
    sub: "Fernway puts your TA team, plant managers and specialist recruiters on one shared pipeline, so skilled roles stop sitting open.",
    pains: [
      ["Skilled roles that stay open", "Machinist, technician and maintenance roles can take months to fill while production waits."],
      ["Agency spend by plant", "When each site uses its own agencies, fees add up and nobody sees the full picture."],
      ["Plant managers out of the loop", "Feedback by phone and email slows decisions, and good candidates accept other offers."],
    ],
  },
  Healthcare: {
    headline: "{c}: one hiring workspace for every site",
    sub: "Fernway brings clinical hiring across every location into one workspace, with shared candidate profiles and compliance checks built in.",
    pains: [
      ["Each site hiring on its own", "Candidates apply to several locations and get lost between them."],
      ["Agency and temporary staffing costs", "Slow hiring for permanent clinical roles means paying for agency cover in the meantime."],
      ["Compliance checks slowing offers", "Licence and background checks handled by hand add days to every hire."],
    ],
  },
  Retail: {
    headline: "{c}: seasonal hiring without the scramble",
    sub: "Fernway lets store managers post roles and shortlist from a phone, while the central TA team keeps one view of every store.",
    pains: [
      ["Hiring store by store", "Store managers juggle hiring with running the store, often in spreadsheets."],
      ["Seasonal peaks", "Hundreds of temporary roles need filling in a few weeks, every year."],
      ["Slow time to offer", "Hourly candidates take the first offer they get, so a slow process loses them."],
    ],
  },
  Logistics: {
    headline: "{c}: hire drivers before your competitors call them back",
    sub: "Fernway gives drivers and warehouse candidates a mobile-first application and moves them through licence and background checks quickly.",
    pains: [
      ["Applicants dropping out", "Long, paper-based processes lose drivers to whoever responds first."],
      ["Constant frontline demand", "Driver and warehouse roles open again as soon as they are filled."],
      ["Checks done by hand", "Licence and background checks tracked in email add days to each hire."],
    ],
  },
  Software: {
    headline: "{c}: scale hiring without scaling the recruiting team",
    sub: "Fernway keeps roles, scorecards and offers in one workspace across every country, with hiring managers giving feedback from Slack.",
    pains: [
      ["Feedback scattered across tools", "Hiring manager feedback lives in Slack threads and spreadsheets, so decisions stall."],
      ["Too many hiring tools", "Separate tools for sourcing, interviews and offers don't talk to each other."],
      ["Growth targets", "Aggressive headcount plans put pressure on a small TA team."],
    ],
  },
  Other: {
    headline: "{c}: hiring that moves as fast as your business",
    sub: "Fernway brings every open role, hiring manager and specialist recruiter into one workspace, so roles get filled faster.",
    pains: [
      ["Roles that stay open", "Open roles cost the business every week they stay unfilled."],
      ["Slow hiring manager feedback", "Candidates wait while feedback is chased by email."],
      ["Limited visibility", "It's hard to see where every candidate is, across every role."],
    ],
  },
};

const INDUSTRY_KEYWORDS: Record<Industry, RegExp> = {
  Manufacturing: /manufactur|industrial|factory|machin|equipment|components|welding|fluid handling|engineering|plant/i,
  Healthcare: /health|medical|clinic|care|hospital|patient|pharma|dental|therapy/i,
  Retail: /retail|store|grocer|shop|footwear|apparel|fashion|consumer|e-?commerce|brand|market/i,
  Logistics: /logistic|freight|shipping|supply chain|fulfil|carrier|transport|3pl|delivery|warehouse/i,
  Software: /software|saas|platform for|developer|app\b|cloud|api|product teams|issue tracking|project/i,
};

export function guessIndustry(text: string): IndustryOrOther {
  let best: IndustryOrOther = "Other";
  let bestHits = 0;
  for (const [ind, re] of Object.entries(INDUSTRY_KEYWORDS) as [Industry, RegExp][]) {
    const hits = (text.match(new RegExp(re.source, "gi")) ?? []).length;
    if (hits > bestHits) {
      best = ind;
      bestHits = hits;
    }
  }
  return best;
}

// Closest neighbour for the second pick when only one case study matches the industry.
const ADJACENT: Record<IndustryOrOther, Industry> = {
  Manufacturing: "Logistics",
  Logistics: "Manufacturing",
  Healthcare: "Retail", // multi-location hiring
  Retail: "Healthcare",
  Software: "Retail",
  Other: "Software",
};

/** Industry match first, then case studies the prospect actually read, then adjacency and tag overlap. */
export function rankCaseStudies(industry: IndustryOrOther, read: string[], text: string): CaseStudy[] {
  const scored = CASE_STUDIES.map((cs) => {
    let s = 0;
    if (cs.industry === industry) s += 10;
    if (read.includes(cs.id)) s += 4;
    if (cs.industry === ADJACENT[industry]) s += 2;
    for (const t of cs.tags) if (text.toLowerCase().includes(t.toLowerCase())) s += 1;
    return { cs, s };
  });
  return scored.sort((a, b) => b.s - a.s).map((x) => x.cs);
}

function whyRelevant(cs: CaseStudy, industry: IndustryOrOther, read: boolean): string {
  const lead = read ? "You read this one already. " : "";
  if (cs.industry === industry) return `${lead}${cs.client} is a ${industry.toLowerCase()} business that faced the same kind of hiring challenge.`;
  return `${lead}${cs.client} shows how ${cs.tags[0]} and ${cs.tags[1]} were handled, which carries over to teams like yours.`;
}

export function rulesWrite(input: {
  companyName: string;
  industry: IndustryOrOther;
  description: string;
  caseStudiesRead: string[];
}): PageContent {
  const copy = COPY[input.industry] ?? COPY.Other;
  const picks = rankCaseStudies(input.industry, input.caseStudiesRead, input.description).slice(0, 2);
  return {
    industry: input.industry,
    companySummary: input.description,
    headline: copy.headline.replace("{c}", input.companyName),
    subheadline: copy.sub,
    painPoints: copy.pains.map(([title, detail]) => ({ title, detail })),
    caseStudies: picks.map((cs) => ({ id: cs.id, whyRelevant: whyRelevant(cs, input.industry, input.caseStudiesRead.includes(cs.id)) })),
    selectionReason: `Rules-based pick: ${picks
      .map((p) => `${p.client} (${p.industry}${input.caseStudiesRead.includes(p.id) ? ", already read" : ""})`)
      .join(" and ")} for a ${input.industry.toLowerCase()} prospect.`,
  };
}
