// Verifies the fact-check guardrail: backup pages and every rules-writer output must pass,
// and deliberately bad drafts must fail. Run with: npm run check-grounding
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
failsOn("superlatives", bad({ headline: "Graco, meet the industry-leading AP platform" }), "No unsupported claims");
failsOn("unknown case study id", bad({ caseStudies: [{ id: "acme-corp", whyRelevant: "x" }, good.caseStudies[1]] }), "Case studies come from our library");

console.log(failures ? `\n${failures} failure(s)` : "\nAll grounding checks behave as expected.");
process.exit(failures ? 1 : 0);
