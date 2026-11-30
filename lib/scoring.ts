import { caseStudyById } from "./content";
import type { VisitEvent } from "./types";

/** Simple, explainable rules. Pricing counts most. */
export const RULES = {
  threshold: 65,
  pricing: 25,
  caseStudy: 15,
  caseStudyIndex: 5,
  home: 5,
  homeCap: 10,
};

export const RULE_TEXT = [
  { label: "Pricing page view", points: `+${RULES.pricing} each` },
  { label: "Case study read", points: `+${RULES.caseStudy} each` },
  { label: "Case study list view", points: `+${RULES.caseStudyIndex} each` },
  { label: "Homepage view", points: `+${RULES.home} each, max ${RULES.homeCap}` },
];

export type PageKind = "pricing" | "case-study" | "case-studies" | "home" | "other";

export function classify(path: string): { kind: PageKind; caseStudyId?: string; label: string } {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/") return { kind: "home", label: "Home" };
  if (p === "/pricing") return { kind: "pricing", label: "Pricing" };
  if (p === "/case-studies") return { kind: "case-studies", label: "Case studies" };
  const m = p.match(/^\/case-studies\/([\w-]+)$/);
  if (m) {
    const cs = caseStudyById(m[1]);
    return { kind: "case-study", caseStudyId: m[1], label: cs ? `Case study: ${cs.client}` : "Case study" };
  }
  return { kind: "other", label: p };
}

export interface ScoreSummary {
  score: number;
  highIntent: boolean;
  visits: number;
  pageViews: number;
  lastSeen?: string;
  counts: { pricing: number; caseStudy: number; caseStudyIndex: number; home: number; other: number };
  caseStudiesRead: string[];
  breakdown: { label: string; points: number }[];
}

export function scoreEvents(events: VisitEvent[]): ScoreSummary {
  const counts = { pricing: 0, caseStudy: 0, caseStudyIndex: 0, home: 0, other: 0 };
  const read = new Set<string>();
  for (const e of events) {
    const c = classify(e.path);
    if (c.kind === "pricing") counts.pricing++;
    else if (c.kind === "case-study") {
      counts.caseStudy++;
      if (c.caseStudyId) read.add(c.caseStudyId);
    } else if (c.kind === "case-studies") counts.caseStudyIndex++;
    else if (c.kind === "home") counts.home++;
    else counts.other++;
  }
  const breakdown = [
    { label: `Pricing ×${counts.pricing}`, points: counts.pricing * RULES.pricing },
    { label: `Case study reads ×${counts.caseStudy}`, points: counts.caseStudy * RULES.caseStudy },
    { label: `Case study list ×${counts.caseStudyIndex}`, points: counts.caseStudyIndex * RULES.caseStudyIndex },
    { label: `Homepage ×${counts.home}`, points: Math.min(counts.home * RULES.home, RULES.homeCap) },
  ].filter((b) => b.points > 0);
  const score = breakdown.reduce((s, b) => s + b.points, 0);
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  return {
    score,
    highIntent: score >= RULES.threshold,
    visits: new Set(events.map((e) => e.sessionId)).size,
    pageViews: events.length,
    lastSeen: sorted.at(-1)?.at,
    counts,
    caseStudiesRead: [...read],
    breakdown,
  };
}
