// Verifies the fact-check guardrail: backup pages and every rules-writer output must pass,
// and deliberately bad drafts must fail. Run with: npm run check-grounding
import { checkNote } from "../lib/buyer-agent";
import { analyseBuyers, rulesSummary } from "../lib/buyers";
import { INDUSTRIES } from "../lib/content";
import { checkGrounding } from "../lib/grounding";
import { rulesWrite } from "../lib/rules-writer";
import { buildSeed } from "../lib/seed";
import type { PageContent } from "../lib/types";

let failures = 0;
const expect = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
};

const seed = buildSeed();
for (const p of seed.pages) {
  const r = checkGrounding(p.content, p.enrichment.name);
  expect(`backup page for ${p.enrichment.name} passes`, r.passed, r.checks.filter((c) => !c.ok).map((c) => c.detail).join("; "));
}

for (const industry of [...INDUSTRIES, "Other" as const]) {
  for (const read of [[], ["kitebase"], ["harlow-precision", "kestrel-freight"]]) {
    const c = rulesWrite({ companyName: "Acme 3D", industry, description: "Acme makes things", caseStudiesRead: read });
    const r = checkGrounding(c, "Acme 3D");
    expect(`rules writer: ${industry}, read=[${read.join(",")}]`, r.passed, r.checks.filter((x) => !x.ok).map((x) => x.detail).join("; "));
  }
}

const good = seed.pages[0].content;
const bad = (patch: Partial<PageContent>): PageContent => ({ ...good, ...patch });
const failsOn = (name: string, content: PageContent, label: string) => {
  const r = checkGrounding(content, "Graco");
  const hit = r.checks.find((c) => c.label === label);
  expect(`rejects ${name}`, !r.passed && !!hit && !hit.ok, hit?.detail);
};
failsOn("invented figure", bad({ subheadline: "Harlow Precision cut costs by 64% in 2 weeks." }), "Every figure traces to a selected case study");
failsOn("figure from an unselected case study", bad({ headline: "Graco, catch $1.2M in billing errors" }), "Every figure traces to a selected case study");
failsOn("figures in pain points", bad({ painPoints: [{ title: "Slow approvals", detail: "Your 40 approvers take 9 days." }, ...good.painPoints.slice(1)] }), "Pain points make no factual claims about the prospect");
failsOn("naming another client", bad({ subheadline: "Like Kestrel Freight and Harlow Precision, cut cycle time." }), "No other clients named");
failsOn("superlatives", bad({ headline: "Graco, meet the industry-leading hiring platform" }), "No unsupported claims");
failsOn("unknown case study id", bad({ caseStudies: [{ id: "acme-corp", whyRelevant: "x" }, good.caseStudies[1]] }), "Case studies come from our library");

// ---- Buyer Finder notes ----
const buyers = analyseBuyers(seed);
const names = [...buyers.candidates.map((c) => c.name), ...buyers.excluded.map((x) => x.name.split(" (")[0])];
const corbel = buyers.candidates.find((c) => c.firmId === "corbel")!;
expect("Buyer Finder ranks Corbel Industrial as Hot", corbel.tier === "Hot");
expect("competitor, consultancy and customer are set aside", ["Hireloop", "Stafflab Recruitment", "Kitebase"].every((n) => buyers.excluded.some((x) => x.name === n)));
for (const c of buyers.candidates) {
  const r = rulesSummary(c);
  expect(`rules note passes for ${c.name}`, checkNote(c, { summary: r.summary, next_step: r.nextStep, recommended_contact_id: r.contactId, lead_case_study: c.leadCaseStudy }, names).length === 0);
}
const note = { summary: "The Head of Talent Acquisition clicked the pricing link 2× and 3 people are engaging.", next_step: "Email Dana.", recommended_contact_id: "corbel-1", lead_case_study: "harlow-precision" };
expect("accepts a grounded buyer note", checkNote(corbel, note, names).length === 0, checkNote(corbel, note, names).join("; "));
const rejects = (name: string, patch: Partial<typeof note>) => {
  const issues = checkNote(corbel, { ...note, ...patch }, names);
  expect(`rejects buyer note with ${name}`, issues.length > 0, issues.join("; "));
};
rejects("an invented number", { summary: "They plan to spend $250K on hiring this year." });
rejects("a contact from another company", { recommended_contact_id: "bluewater-1" });
rejects("another prospect named", { next_step: "Mention that Bluewater Cold Chain is also evaluating us." });
rejects("markup", { next_step: "Email Dana.</br>" });

console.log(failures ? `\n${failures} failure(s)` : "\nAll grounding checks behave as expected.");
process.exit(failures ? 1 : 0);
