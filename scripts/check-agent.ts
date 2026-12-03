// Tests for the Buyer Intent Agent's deterministic parts. Run with: npm run check-agent
import { analyseOutcomes } from "../lib/agent/insights";
import { applyIdentification, importEngagementCsv, ingestWebsite, normaliseIdentification, parseCsv } from "../lib/agent/ingest";
import { checkOutreach } from "../lib/agent/outreach";
import { validateResearch } from "../lib/agent/research";
import { normaliseDomain, upsertPerson } from "../lib/agent/resolve";
import { scoreCompany } from "../lib/agent/scoring";
import { addDemoData, buildAgentSeed, emptyAgentDB, removeDemoData } from "../lib/agent/seed";

let failures = 0;
const expect = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
};

// ---- domain normalisation and company resolution ----
expect("normalises URL to domain", normaliseDomain("https://www.Acme.com/pricing?x=1") === "acme.com");
expect("takes domain from a work email", normaliseDomain("jane@acme.co.uk") === "acme.co.uk");
expect("ignores free-mail domains", normaliseDomain("jane@gmail.com") === null);
expect("ignores social domains", normaliseDomain("linkedin.com") === null);

// ---- website ingestion: anonymous, identified, duplicates ----
{
  const db = emptyAgentDB();
  const ev = { site: db.settings.siteKey, vid: "v1", sid: "s1", url: "https://x.test/pricing", path: "/pricing", ts: Date.now() };
  const r1 = ingestWebsite(db, ev);
  expect("unidentified visitor stays anonymous", r1.match === "anonymous" && r1.companyId === null && r1.stored);
  const r2 = ingestWebsite(db, { ...ev, ts: Date.now() + 1000 });
  expect("duplicate page view in the same 30 minutes is dropped", r2.duplicate === true && db.signals.length === 1);
  const r3 = ingestWebsite(db, { ...ev, path: "/contact", url: "https://x.test/contact", hint: "acme.com" });
  expect("mock provider identifies the company from the hint", r3.match === "company" && !!r3.companyId);
  expect("earlier anonymous views are attached once identified", db.signals.every((s) => s.companyId === r3.companyId));
  expect("contact page is classified", db.signals.some((s) => s.type === "contact_view"));
  const c = db.companies[0];
  const sc = scoreCompany(c, db.signals, db.people, db.settings);
  expect("score explains every point", sc.lines.length > 0 && sc.explanation.some((l) => l.includes("pricing")), sc.explanation.join("; "));
}

// ---- high-intent trigger ----
{
  const db = emptyAgentDB();
  let crossed = false;
  ["/pricing", "/contact", "/case-studies/x", "/pricing"].forEach((path, i) => {
    const r = ingestWebsite(db, { site: "", vid: "v2", sid: `s${i}`, url: `https://x.test${path}`, path, hint: "bigco.com", ts: Date.now() - (3 - i) * 3_600_000 * 24 });
    crossed ||= r.crossedHigh;
  });
  const c = db.companies[0];
  expect("crossing the high threshold triggers research once", crossed && !!c.autoTriggeredAt, `score ${scoreCompany(c, db.signals, db.people, db.settings).score}`);
}

// ---- webhook identification ----
{
  const db = emptyAgentDB();
  ingestWebsite({ ...db, settings: { ...db.settings, identification: { provider: "webhook-only" } } } as typeof db, { site: "", vid: "anon-9", sid: "s", url: "https://x.test/", path: "/" });
  const db2 = emptyAgentDB();
  db2.settings.identification.provider = "webhook-only";
  ingestWebsite(db2, { site: "", vid: "anon-9", sid: "s", url: "https://x.test/pricing", path: "/pricing" });
  const r = applyIdentification(db2, normaliseIdentification("generic", { anonymous_id: "anon-9", company: { domain: "www.globex.com", name: "Globex" }, confidence: 0.8 }));
  expect("generic webhook links the anonymous visitor to a company", r.match === "company" && db2.signals[0].companyId === r.companyId);
  const low = applyIdentification(db2, normaliseIdentification("generic", { company: { domain: "maybe.com" }, confidence: 0.1 }));
  expect("low-confidence identification does not create a company", low.companyId === null && !db2.companies.some((c) => c.domain === "maybe.com"));
  const rb = normaliseIdentification("rb2b", { "First Name": "Ada", "Last Name": "Byrne", Title: "CFO", "Company Name": "Initech", Website: "https://initech.com", "Captured URL": "https://x.test/pricing", "Employee Count": "1,001-5,000" });
  expect("RB2B payload maps to company and person", rb.domain === "https://initech.com" && rb.person?.name === "Ada Byrne" && rb.employees === 1001);
}

// ---- CSV import and name-only matching ----
{
  const db = emptyAgentDB();
  db.companies.push({ id: "co-1", domain: "acme.com", name: "Acme Corp", idSource: "test", idConfidence: 1, createdAt: "", updatedAt: "" });
  const csv = `platform,date,name,title,company,company_domain,profile_url,engagement,post_url
linkedin,2026-11-30,Jane Doe,CFO,Acme,acme.com,https://linkedin.com/in/jane,comment,p1
linkedin,2026-11-30,Jane Doe,CFO,Acme,acme.com,https://linkedin.com/in/jane,comment,p1
linkedin,2026-11-30,"Lee, Sam",Controller,Acme Corp Inc,,https://linkedin.com/in/sam,like,p2
instagram,2026-11-30,someone,,,,,dance,p3
newsletter,2026-11-30,Pat Kim,AP Manager,Other Co,pat@otherco.com,,click,nl-1`;
  const rep = importEngagementCsv(db, csv);
  expect("CSV rows import with duplicates dropped", rep.imported === 3 && rep.duplicates === 1, JSON.stringify(rep));
  expect("quoted CSV cells parse", parseCsv('a,"b, c",d')[0][1] === "b, c");
  const sam = db.people.find((p) => p.name === "Lee, Sam")!;
  expect("company name alone is never merged automatically", sam.companyId === null && sam.possibleCompanyId === "co-1");
  expect("work email domain creates the company", db.companies.some((c) => c.domain === "otherco.com"));
  expect("bad engagement type is reported, not imported", rep.errors.some((e) => e.includes("dance")));
  const p2 = upsertPerson(db, { name: "Jane Doe", profileUrl: "https://linkedin.com/in/jane/", companyId: "co-1", source: "x", confidence: 1 });
  expect("people are de-duplicated by profile URL", p2.id === db.people.find((p) => p.name === "Jane Doe")!.id);
}

// ---- demo data and exclusions ----
{
  const db = buildAgentSeed();
  const competitor = db.companies.find((c) => c.domain === "hireloop.example")!;
  expect("competitor is excluded however engaged", scoreCompany(competitor, db.signals, db.people, db.settings).category === "Excluded");
  const corbel = db.companies.find((c) => c.domain === "corbelindustrial.example")!;
  expect("Corbel Industrial is high intent in the demo", scoreCompany(corbel, db.signals, db.people, db.settings).category === "High");
  removeDemoData(db);
  expect("removing demo data leaves nothing demo behind", !db.companies.length && !db.signals.length && !db.outreach.length);
  addDemoData(db);
  expect("demo data reloads", db.companies.length === 16);
}

// ---- research validation ----
{
  const people = [{ id: "p1", companyId: "c", name: "Dana Kowalski", title: "Head of Talent Acquisition", source: "x", confidence: 1, createdAt: "" }];
  const good = {
    company_summary: "Corbel makes pumps and valves across four plants.",
    industry: "Manufacturing",
    likely_pain_points: ["Skilled roles may stay open for months", "Hiring manager feedback may be slow", "Plants may use different agencies"],
    business_opportunities: ["One shared hiring pipeline across plants"],
    recommended_person: { known_person_id: "p1", name: "Dana Kowalski", designation: "Head of Talent Acquisition", profile_url: "", confidence: "high" as const, basis: "engaged_with_us" as const },
    why_now: "Pricing was viewed 2 times this week and 3 people are engaging.",
    recommended_case_study: "harlow-precision",
    priority: "high" as const,
    research_sources: ["INTERNAL"],
  };
  const ctx = { sources: [{ id: "S1", url: "https://x", label: "x", text: "Corbel makes pumps, valves across four plants." }], internalText: "2 pricing page visits. 3 people engaging.", people, identifiedVisitorIds: new Set<string | null>(), otherCompanyNames: ["Bluewater Cold Chain"] };
  expect("valid research passes", validateResearch(good, ctx).length === 0, validateResearch(good, ctx).join("; "));
  expect("rejects invented figures", validateResearch({ ...good, company_summary: "Corbel has 4,000 employees." }, ctx).length > 0);
  expect("rejects claiming a person visited the site", validateResearch({ ...good, why_now: "Dana visited the pricing page twice." }, ctx).length > 0);
  expect("rejects a contact who is not known or on their site", validateResearch({ ...good, recommended_person: { ...good.recommended_person, known_person_id: "", name: "John Smith", basis: "team_page" } }, ctx).length > 0);
  expect("rejects naming another prospect", validateResearch({ ...good, why_now: "Like Bluewater Cold Chain, they are active." }, ctx).length > 0);
}

// ---- outreach checks ----
{
  const ctx = { caseStudyId: "harlow-precision", contactName: "Dana Kowalski", otherNames: ["Bluewater Cold Chain"], companyName: "Corbel Industrial", kind: "email" as const };
  const body = "Hi Dana,\n\nTalent teams at plants like Corbel Industrial often wait months to fill skilled roles. Harlow Precision went from 62 → 28 days time to fill skilled roles.\n\nWould a 20-minute call help?\n\nJordan";
  const ok = checkOutreach({ subject: "Skilled hiring at Corbel", body }, ctx);
  expect("grounded email passes", ok.every((c) => c.ok), ok.filter((c) => !c.ok).map((c) => c.detail).join("; "));
  const fails = (name: string, b: string, kind: "email" | "linkedin" = "email") => {
    const r = checkOutreach({ subject: "Hi", body: b }, { ...ctx, kind });
    expect(`outreach check rejects ${name}`, r.some((c) => !c.ok));
  };
  fails("mentioning website visits", body.replace("Talent teams", "I noticed you visited our pricing page. Talent teams"));
  fails("an invented figure", body.replace("62 → 28 days", "a 64% saving"));
  fails("another case study client", body + "\nKestrel Freight did the same.");
  fails("another prospect", body + "\nBluewater Cold Chain is also looking.");
  fails("the wrong first name", body.replace("Hi Dana", "Hi Marcus"));
  fails("hype", body.replace("often match", "use our industry-leading tool to match"));
  fails("a LinkedIn note over 300 characters", "x".repeat(320), "linkedin");
}

// ---- insights never change weights on their own ----
{
  const db = buildAgentSeed();
  const before = JSON.stringify(db.settings.weights);
  const a = analyseOutcomes(db);
  expect("outcome analysis runs on demo outcomes", a.decided >= 5, `${a.decided} decided`);
  expect("analysis does not modify weights", JSON.stringify(db.settings.weights) === before);
}

console.log(failures ? `\n${failures} failure(s)` : "\nAll agent checks passed.");
process.exit(failures ? 1 : 0);
