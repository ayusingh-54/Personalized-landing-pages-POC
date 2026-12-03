import { baseUrl } from "../base-url";
import { BRAND } from "../content";
import { buildEngagementEvents, FIRMS, PEOPLE, type EngagementType } from "../engagement-data";
import { DEFAULT_WEIGHTS, scoreAll } from "./scoring";
import type { AgentDB, Settings, Signal, SignalType } from "./types";

// Sample dataset for the demo workspace. Every company and person is fictional
// (".example" domains) and every record is flagged `demo: true`, so the UI labels it
// and "Remove demo data" deletes it without touching live data.

const DAY = 86_400_000;

export function defaultSettings(): Settings {
  return {
    business: { name: BRAND.name, website: baseUrl(), product: "Hiring platform for talent acquisition teams", valueProp: BRAND.oneLiner },
    icp: {
      industries: ["Manufacturing", "Logistics", "Freight", "Distribution", "Healthcare", "Retail"],
      sizeMin: 200,
      sizeMax: 5000,
      roles: ["Chief People Officer", "VP People", "VP Talent", "Head of Talent Acquisition", "Director of Talent Acquisition", "Talent Acquisition", "HR Director", "Head of People", "Recruiting"],
      locations: ["North America", "UK"],
      excludedIndustries: ["Education", "Recruitment agency"],
      excluded: [
        { domain: "hireloop.example", reason: "Competitor" },
        { domain: "stafflab.example", reason: "Recruitment agency (partner, not buyer)" },
        { domain: "kitebase.example", reason: "Existing customer" },
      ],
    },
    weights: { ...DEFAULT_WEIGHTS },
    halfLifeDays: 14,
    thresholds: { high: 70, medium: 40 },
    pagePatterns: { pricing: "/pricing", contact: "/contact|/demo|/book", caseStudy: "/case-stud|/customers|/stories", product: "/product|/features|/platform|/how-it-works" },
    identification: { provider: "mock" },
    notifications: { slack: true, email: false, emailTo: "", deliveryHourUtc: 3 },
    autoResearch: true,
    siteKey: `site_${Math.random().toString(36).slice(2, 12)}`,
  };
}

export function emptyAgentDB(): AgentDB {
  return { version: 1, settings: defaultSettings(), companies: [], people: [], visitors: [], signals: [], snapshots: [], research: [], outreach: [], digests: [], audit: [], weightHistory: [] };
}

const TYPE_MAP: Record<EngagementType, SignalType> = {
  newsletter_open: "newsletter_open",
  newsletter_click: "newsletter_click",
  newsletter_reply: "newsletter_reply",
  linkedin_like: "linkedin_like",
  linkedin_comment: "linkedin_comment",
  linkedin_repost: "linkedin_repost",
  linkedin_follow: "linkedin_follow",
  linkedin_profile_visit: "linkedin_page_visit",
};

// [firm, [[daysAgo, paths]]]: website sessions identified by the (mock) visitor-ID provider
const WEB: [string, [number, string[]][]][] = [
  ["corbel", [[9, ["/", "/case-studies/harlow-precision"]], [4, ["/pricing", "/case-studies"]], [1, ["/pricing", "/contact"]]]],
  ["bluewater", [[6, ["/", "/case-studies/kestrel-freight"]], [2, ["/pricing"]]]],
  ["helix", [[3, ["/pricing", "/product"]], [1, ["/pricing", "/case-studies/harlow-precision"]]]],
  ["marlow", [[8, ["/product"]]]],
  ["tessellate", [[12, ["/"]]]],
  ["ostara", [[15, ["/", "/case-studies/pantrygo-markets"]]]],
  ["payquill", [[2, ["/pricing", "/product"]], [1, ["/pricing"]]]],
];

const HISTORY: [string, "replied" | "meeting_booked" | "not_interested" | "no_response" | "converted", number][] = [
  ["ridgeline", "meeting_booked", 20],
  ["ostara", "replied", 18],
  ["halcyon", "no_response", 25],
  ["arbor", "not_interested", 16],
  ["pinecrest", "no_response", 21],
  ["vantage", "not_interested", 14],
  ["nimbus", "no_response", 22],
];

export function classifyPath(path: string, s: Settings): SignalType {
  const p = path.toLowerCase();
  const t = (re: string) => re && new RegExp(re, "i").test(p);
  if (t(s.pagePatterns.pricing)) return "pricing_view";
  if (t(s.pagePatterns.contact)) return "contact_view";
  if (t(s.pagePatterns.caseStudy)) return "case_study_view";
  if (t(s.pagePatterns.product)) return "product_view";
  return "page_view";
}

/** Adds the sample dataset to a workspace (keeps settings and live data). */
export function addDemoData(db: AgentDB, now = Date.now()) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const created = iso(now - 45 * DAY);
  const idOf = (firm: string) => `demo-${firm}`;

  for (const f of FIRMS) {
    if (db.companies.some((c) => c.domain === f.domain)) continue;
    db.companies.push({ id: idOf(f.id), domain: f.domain, name: f.name, industry: f.industry, employees: f.employees, location: f.region, description: f.description, idSource: "demo seed", idConfidence: 1, createdAt: created, updatedAt: created, demo: true });
  }
  for (const p of PEOPLE) {
    db.people.push({ id: `demo-${p.id}`, companyId: p.firmId ? idOf(p.firmId) : null, name: p.name, title: p.title, source: "demo seed (LinkedIn / newsletter)", confidence: 1, createdAt: created, demo: true });
  }
  // A person whose source only gave a company name: shown as an uncertain match.
  db.people.push({ id: "demo-uncertain-1", companyId: null, companyName: "Corbel Industrial Inc.", possibleCompanyId: idOf("corbel"), name: "Wes Turner", title: "Plant HR Lead", source: "demo seed (LinkedIn CSV, no domain)", confidence: 0.5, createdAt: created, demo: true });

  const signals: Signal[] = [];
  for (const e of buildEngagementEvents(now)) {
    signals.push({ id: `demo-${e.id}`, companyId: e.firmId ? idOf(e.firmId) : null, personId: `demo-${e.personId}`, source: e.channel, type: TYPE_MAP[e.type], title: e.ref, dedupeKey: `demo|${e.id}`, at: e.at, createdAt: e.at, demo: true });
  }
  signals.push({ id: "demo-unc-1", companyId: null, personId: "demo-uncertain-1", source: "linkedin", type: "linkedin_comment", title: "Kestrel Freight now hires drivers in 7 days, not 18", dedupeKey: "demo|unc-1", at: iso(now - 2 * DAY), createdAt: iso(now - 2 * DAY), demo: true });

  for (const [firm, sessions] of WEB) {
    const vid = `demo-v-${firm}`;
    db.visitors.push({ id: vid, companyId: idOf(firm), match: "company", provider: "demo seed", confidence: 0.9, identifiedAt: iso(now - sessions[0][0] * DAY), firstSeen: iso(now - sessions[0][0] * DAY), lastSeen: iso(now - sessions[sessions.length - 1][0] * DAY) });
    sessions.forEach(([daysAgo, paths], si) => {
      paths.forEach((path, pi) => {
        const at = iso(now - daysAgo * DAY + pi * 90_000);
        signals.push({ id: `demo-w-${firm}-${si}-${pi}`, companyId: idOf(firm), personId: null, visitorId: vid, sessionId: `demo-${firm}-${si}`, source: "website", type: classifyPath(path, db.settings), url: path, title: path, dedupeKey: `demo|w|${firm}|${si}|${pi}`, at, createdAt: at, demo: true });
      });
    });
  }
  // two anonymous visitors (no company could be identified)
  for (const [i, path] of ["/pricing", "/case-studies/meridale-health"].entries()) {
    const at = iso(now - (i + 1) * DAY);
    db.visitors.push({ id: `demo-anon-${i}`, companyId: null, match: "anonymous", provider: "demo seed", confidence: 0, firstSeen: at, lastSeen: at });
    signals.push({ id: `demo-anon-${i}`, companyId: null, personId: null, visitorId: `demo-anon-${i}`, sessionId: `demo-anon-${i}`, source: "website", type: classifyPath(path, db.settings), url: path, title: path, dedupeKey: `demo|anon|${i}`, at, createdAt: at, demo: true });
  }
  db.signals.push(...signals);

  // historical outreach outcomes, so the insights page has something to learn from
  for (const [firm, outcome, daysAgo] of HISTORY) {
    const at = iso(now - daysAgo * DAY);
    const person = PEOPLE.find((p) => p.firmId === firm);
    db.outreach.push({ id: `demo-out-${firm}`, companyId: idOf(firm), personId: person ? `demo-${person.id}` : undefined, kind: "email", subject: "(historical demo record)", body: "Sample outreach record from the demo dataset.", by: "rules", checks: [], status: "contacted", outcome, createdAt: at, updatedAt: at, demo: true });
  }

  // yesterday's snapshot, computed from the data as it stood then
  const yesterday = scoreAll(db, now - DAY);
  const date = iso(now - DAY).slice(0, 10);
  db.snapshots = db.snapshots.filter((s) => s.date !== date);
  db.snapshots.push({ date, scores: Object.fromEntries([...yesterday].map(([id, s]) => [id, s.score])) });
}

export function removeDemoData(db: AgentDB) {
  const demoCompanies = new Set(db.companies.filter((c) => c.demo).map((c) => c.id));
  db.companies = db.companies.filter((c) => !c.demo);
  db.people = db.people.filter((p) => !p.demo);
  db.signals = db.signals.filter((s) => !s.demo);
  db.visitors = db.visitors.filter((v) => !v.id.startsWith("demo-"));
  db.outreach = db.outreach.filter((o) => !o.demo && !demoCompanies.has(o.companyId));
  db.research = db.research.filter((r) => !demoCompanies.has(r.companyId));
  for (const s of db.snapshots) for (const id of demoCompanies) delete s.scores[id];
}

export function buildAgentSeed(): AgentDB {
  const db = emptyAgentDB();
  addDemoData(db);
  return db;
}
