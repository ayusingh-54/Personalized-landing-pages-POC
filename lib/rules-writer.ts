import { CASE_STUDIES, type CaseStudy, type Industry, type IndustryOrOther } from "./content";
import type { PageContent } from "./types";

// Deterministic writer used when no ANTHROPIC_API_KEY is set, or as the safety net
// when the AI draft fails the grounding check twice. It only recombines library facts.

const COPY: Record<Industry | "Other", { headline: string; sub: string; pains: [string, string][] }> = {
  Manufacturing: {
    headline: "{c}: match every supplier invoice without the paper chase",
    sub: "Fernway matches supplier invoices to purchase orders and receipts automatically, so your AP team only touches the exceptions.",
    pains: [
      ["Manual three-way matching", "Checking each invoice against the purchase order and goods receipt by hand slows every approval."],
      ["Missed early-payment discounts", "When approvals take weeks, supplier discount windows close before invoices are paid."],
      ["Invoices arriving every which way", "PDFs, paper and supplier portals across sites make it hard to know what is waiting for approval."],
    ],
  },
  Healthcare: {
    headline: "{c}: one approval trail for every facility",
    sub: "Fernway brings invoices from every location into one inbox, routes them by facility and spend category, and records who approved what.",
    pains: [
      ["Invoices scattered across locations", "Supply, equipment and contractor invoices land at different sites with no single view of what is owed."],
      ["Approvals stuck in email", "Approvers juggle clinical work and finance requests, so invoices wait in inboxes."],
      ["Audit pressure", "Reconstructing who approved a payment, and when, takes hours when the trail lives in email threads."],
    ],
  },
  Retail: {
    headline: "{c}: keep AP calm through every peak season",
    sub: "Fernway captures vendor invoices at store level, catches duplicates before they are paid, and keeps month-end close on schedule.",
    pains: [
      ["Invoices handled store by store", "When vendors invoice individual locations, invoices get lost, delayed or keyed twice."],
      ["Duplicate payments", "The same vendor invoice can arrive through several channels and slip through to payment."],
      ["Seasonal volume spikes", "Peak trading periods bring a surge of invoices without a matching increase in AP headcount."],
    ],
  },
  Logistics: {
    headline: "{c}: check every carrier invoice before the money leaves",
    sub: "Fernway compares each carrier invoice line with the rate confirmation and proof of delivery, and flags discrepancies before payment.",
    pains: [
      ["Accessorial charges that don't match", "Detention, lumper fees and fuel surcharges often differ from what was agreed on the rate confirmation."],
      ["Manual freight audit", "Checking carrier invoices line by line ties up skilled people on repetitive work."],
      ["Carrier payment disputes", "Errors caught after payment turn into slow back-and-forth with carriers."],
    ],
  },
  Software: {
    headline: "{c}: a faster close across every entity",
    sub: "Fernway runs multi-entity, multi-currency AP in one place, synced with your ERP, with budget owners approving from Slack.",
    pains: [
      ["Spend spread across entities", "Subscriptions, contractors and cloud bills sit in different entities and currencies."],
      ["Spreadsheet-driven AP", "Tracking invoices and approvals in spreadsheets doesn't keep up with a growing company."],
      ["A slow month-end close", "Chasing approvals and missing invoices pushes the close out every month."],
    ],
  },
  Other: {
    headline: "{c}: accounts payable without the busywork",
    sub: "Fernway captures every supplier invoice, matches it, routes it for approval and gets it paid, so your finance team can focus on control.",
    pains: [
      ["Manual data entry", "Keying invoice details by hand is slow and error-prone."],
      ["Approvals that stall", "Invoices wait in inboxes while approvers are busy with other work."],
      ["Limited visibility", "It's hard to see what is owed, to whom, and when it will be paid."],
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
  Healthcare: "Retail", // multi-location spend and approvals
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
  if (cs.industry === industry) return `${lead}${cs.client} is a ${industry.toLowerCase()} business that faced the same kind of AP workload.`;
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
