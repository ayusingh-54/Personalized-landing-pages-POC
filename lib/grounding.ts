import { CASE_STUDIES, caseStudyById, type CaseStudy } from "./content";
import type { GroundingCheck, GroundingReport, PageContent } from "./types";

// Guardrail that runs on every generated page before it can be published.
// The writer may only use facts from the case study library: every figure on the page
// must appear in one of the two selected case studies, no other client may be named,
// and pain points (which are about the prospect) may not contain figures at all.

const NUMBER_RE = /\d+(?:,\d{3})*(?:\.\d+)?/g;

const BANNED = [
  /\bguarantee[sd]?\b/i,
  /#\s?1\b/,
  /\bnumber one\b/i,
  /\bindustry[- ]leading\b/i,
  /\bworld[- ]class\b/i,
  /\bbest[- ]in[- ]class\b/i,
  /\bfortune\s?\d+/i,
  /\btrusted by (thousands|hundreds|millions)\b/i,
  /\baward[- ]winning\b/i,
  /\b(always|never) (miss|fail)\b/i,
];

const norm = (n: string) => n.replace(/,/g, "");

export function numbersIn(text: string): string[] {
  return (text.match(NUMBER_RE) ?? []).map(norm);
}

export function caseStudyText(cs: CaseStudy): string {
  return [
    cs.client,
    cs.clientDescription,
    cs.challenge,
    cs.solution,
    ...cs.results.flatMap((r) => [r.value, r.label]),
    cs.quote.text,
  ].join(" \n ");
}

function publicTexts(c: PageContent): { where: string; text: string }[] {
  return [
    { where: "headline", text: c.headline },
    { where: "subheadline", text: c.subheadline },
    ...c.painPoints.flatMap((p, i) => [
      { where: `pain point ${i + 1}`, text: `${p.title} ${p.detail}` },
    ]),
    ...c.caseStudies.map((cs, i) => ({ where: `case study note ${i + 1}`, text: cs.whyRelevant })),
  ];
}

export function checkGrounding(c: PageContent, prospectName: string): GroundingReport {
  const checks: GroundingCheck[] = [];
  const figuresUsed: { figure: string; source: string }[] = [];

  // 1. Case studies exist in the library
  const ids = c.caseStudies.map((s) => s.id);
  const selected = ids.map(caseStudyById).filter((x): x is CaseStudy => !!x);
  const libOk = ids.length === 2 && selected.length === 2 && new Set(ids).size === 2;
  checks.push({
    label: "Case studies come from our library",
    ok: libOk,
    detail: libOk
      ? `Selected ${selected.map((s) => s.client).join(" and ")}`
      : `Expected 2 distinct library case studies, got: ${ids.join(", ") || "none"}`,
  });

  // 2. Every figure traces back to a selected case study
  const allowed = new Map<string, string>();
  for (const cs of selected)
    for (const n of new Set(numbersIn(caseStudyText(cs)))) allowed.set(n, allowed.has(n) ? `${allowed.get(n)} / ${cs.client}` : cs.client);
  for (const n of numbersIn(prospectName)) allowed.set(n, `${prospectName} (company name)`);
  const unknown: string[] = [];
  for (const { where, text } of publicTexts(c)) {
    if (where.startsWith("pain point")) continue; // checked separately below
    for (const n of numbersIn(text)) {
      const src = allowed.get(n);
      if (src) {
        if (!figuresUsed.some((f) => f.figure === n)) figuresUsed.push({ figure: n, source: src });
      } else unknown.push(`"${n}" in ${where}`);
    }
  }
  checks.push({
    label: "Every figure traces to a selected case study",
    ok: unknown.length === 0,
    detail:
      unknown.length === 0
        ? figuresUsed.length
          ? `${figuresUsed.length} figure(s), all sourced`
          : "No figures in the copy"
        : `Unsourced: ${unknown.join(", ")}`,
  });

  // 3. Pain points are hypotheses, so they carry no figures
  const ppFigures = c.painPoints.flatMap((p, i) => numbersIn(`${p.title} ${p.detail}`).map((n) => `"${n}" in pain point ${i + 1}`));
  const ppOk = c.painPoints.length === 3 && ppFigures.length === 0;
  checks.push({
    label: "Pain points make no factual claims about the prospect",
    ok: ppOk,
    detail: ppOk ? "3 pain points, no figures" : c.painPoints.length !== 3 ? `Expected 3 pain points, got ${c.painPoints.length}` : `Figures found: ${ppFigures.join(", ")}`,
  });

  // 4. No client named except the selected ones
  const others = CASE_STUDIES.filter((cs) => !ids.includes(cs.id));
  const named: string[] = [];
  for (const { where, text } of publicTexts(c)) {
    for (const cs of others) {
      const first = cs.client.split(" ")[0];
      if (new RegExp(`\\b${first}\\b`, "i").test(text)) named.push(`${cs.client} in ${where}`);
    }
  }
  checks.push({
    label: "No other clients named",
    ok: named.length === 0,
    detail: named.length === 0 ? "Only the selected case study clients appear" : named.join(", "),
  });

  // 5. No unsupported marketing claims
  const claims: string[] = [];
  for (const { where, text } of publicTexts(c)) {
    for (const re of BANNED) {
      const m = text.match(re);
      if (m) claims.push(`"${m[0]}" in ${where}`);
    }
  }
  checks.push({
    label: "No unsupported claims",
    ok: claims.length === 0,
    detail: claims.length === 0 ? "No superlatives, guarantees or client-count claims" : claims.join(", "),
  });

  // 6. Copy fits the template slots
  const tooLong: string[] = [];
  if (c.headline.length > 90) tooLong.push(`headline ${c.headline.length}/90`);
  if (c.subheadline.length > 240) tooLong.push(`subheadline ${c.subheadline.length}/240`);
  c.painPoints.forEach((p, i) => {
    if (p.title.length > 60) tooLong.push(`pain point ${i + 1} title ${p.title.length}/60`);
    if (p.detail.length > 200) tooLong.push(`pain point ${i + 1} ${p.detail.length}/200`);
  });
  c.caseStudies.forEach((s, i) => {
    if (s.whyRelevant.length > 200) tooLong.push(`case study note ${i + 1} ${s.whyRelevant.length}/200`);
  });
  if (!c.headline.trim()) tooLong.push("headline is empty");
  checks.push({
    label: "Copy fits the page template",
    ok: tooLong.length === 0,
    detail: tooLong.length === 0 ? "All slots within length limits" : tooLong.join(", "),
  });

  return { passed: checks.every((x) => x.ok), checks, figuresUsed };
}
