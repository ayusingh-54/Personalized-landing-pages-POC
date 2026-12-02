import type { AgentCompany, AgentDB, AgentPerson, Settings, Signal, SignalType, WeightKey } from "./types";

// Company-level intent scoring. Rules-based and explainable: every point on the score
// comes from a line in the breakdown. The score is a prioritisation estimate, not proof
// that a company will buy.

export const DEFAULT_WEIGHTS: Record<WeightKey, number> = {
  page_view: 2,
  pricing_view: 30,
  product_view: 10,
  case_study_view: 15,
  contact_view: 20,
  linkedin_like: 5,
  linkedin_comment: 10,
  linkedin_repost: 8,
  linkedin_follow: 3,
  linkedin_page_visit: 5,
  instagram_like: 3,
  instagram_comment: 8,
  newsletter_open: 1,
  newsletter_click: 5,
  newsletter_reply: 15,
  repeat_visit: 15,
  repeat_social: 15,
  multiple_people: 20,
};

export const LABELS: Record<WeightKey, [string, string]> = {
  page_view: ["website page view", "website page views"],
  pricing_view: ["pricing page visit", "pricing page visits"],
  product_view: ["product page visit", "product page visits"],
  case_study_view: ["case study visit", "case study visits"],
  contact_view: ["contact / demo page visit", "contact / demo page visits"],
  linkedin_like: ["LinkedIn like", "LinkedIn likes"],
  linkedin_comment: ["LinkedIn comment", "LinkedIn comments"],
  linkedin_repost: ["LinkedIn repost", "LinkedIn reposts"],
  linkedin_follow: ["LinkedIn follow", "LinkedIn follows"],
  linkedin_page_visit: ["LinkedIn page visit", "LinkedIn page visits"],
  instagram_like: ["Instagram like", "Instagram likes"],
  instagram_comment: ["Instagram comment", "Instagram comments"],
  newsletter_open: ["newsletter open", "newsletter opens"],
  newsletter_click: ["newsletter link click", "newsletter link clicks"],
  newsletter_reply: ["newsletter reply", "newsletter replies"],
  repeat_visit: ["repeat website visit", "repeat website visits"],
  repeat_social: ["person engaging repeatedly", "people engaging repeatedly"],
  multiple_people: ["extra person engaging", "extra people engaging"],
};

export const label = (k: WeightKey, n: number) => `${n} ${LABELS[k][n === 1 ? 0 : 1]}`;

/** Each signal type can add at most 3× its weight, so 40 newsletter opens can't outweigh a pricing visit. */
const CAP_MULTIPLIER = 3;
const DAY = 86_400_000;

export type Category = "High" | "Medium" | "Low" | "Excluded";

export interface ScoreLine {
  key: WeightKey;
  count: number;
  points: number; // after decay and cap
  text: string;
}

export interface CompanyScore {
  score: number;
  category: Category;
  lines: ScoreLine[];
  explanation: string[];
  counts: Partial<Record<SignalType, number>>;
  sessions7d: number;
  websiteVisits: number;
  socialEngagements: number;
  peopleCount: number;
  lastActivity?: string;
  excludedReason?: string;
}

export function decay(ageMs: number, halfLifeDays: number) {
  return Math.pow(0.5, Math.max(0, ageMs) / (halfLifeDays * DAY));
}

export const WEBSITE_TYPES: SignalType[] = ["page_view", "pricing_view", "product_view", "case_study_view", "contact_view"];

export function exclusionFor(c: AgentCompany, s: Settings): string | undefined {
  const ex = s.icp.excluded.find((x) => x.domain.toLowerCase() === c.domain.toLowerCase());
  if (ex) return ex.reason;
  const ind = (c.industry ?? "").toLowerCase();
  const bad = s.icp.excludedIndustries.find((x) => x.trim() && ind.includes(x.trim().toLowerCase()));
  return bad ? `Excluded industry (${bad})` : undefined;
}

export function scoreCompany(company: AgentCompany, signals: Signal[], people: AgentPerson[], s: Settings, now = Date.now()): CompanyScore {
  const mine = signals.filter((x) => x.companyId === company.id && new Date(x.at).getTime() <= now);
  const w = s.weights;
  const lines: ScoreLine[] = [];
  const counts: Partial<Record<SignalType, number>> = {};
  const raw: Partial<Record<WeightKey, number>> = {};

  for (const sig of mine) {
    counts[sig.type] = (counts[sig.type] ?? 0) + 1;
    raw[sig.type] = (raw[sig.type] ?? 0) + (w[sig.type] ?? 0) * decay(now - new Date(sig.at).getTime(), s.halfLifeDays);
  }
  for (const [k, pts] of Object.entries(raw) as [SignalType, number][]) {
    const cap = (w[k] ?? 0) * CAP_MULTIPLIER;
    const points = Math.min(pts, cap);
    if (points >= 0.5) lines.push({ key: k, count: counts[k]!, points, text: label(k, counts[k]!) });
  }

  // repeat visits: distinct website sessions beyond the first (max 2 counted)
  const web = mine.filter((x) => WEBSITE_TYPES.includes(x.type));
  const sessions = [...new Set(web.map((x) => x.sessionId ?? x.at.slice(0, 10)))];
  const lastWeb = web.reduce((m, x) => Math.max(m, new Date(x.at).getTime()), 0);
  if (sessions.length > 1) {
    const n = Math.min(sessions.length - 1, 2);
    const points = w.repeat_visit * n * decay(now - lastWeb, s.halfLifeDays);
    if (points >= 0.5) lines.push({ key: "repeat_visit", count: sessions.length - 1, points, text: `${sessions.length} separate website sessions` });
  }

  // people: repeat social engagement and multiple people engaging
  const social = mine.filter((x) => (x.source === "linkedin" || x.source === "instagram") && x.personId);
  const byPerson = new Map<string, Set<string>>();
  for (const x of social) {
    const set = byPerson.get(x.personId!) ?? new Set<string>();
    set.add(x.title ?? x.url ?? x.at.slice(0, 10));
    byPerson.set(x.personId!, set);
  }
  const repeaters = [...byPerson.values()].filter((set) => set.size >= 2).length;
  if (repeaters) lines.push({ key: "repeat_social", count: repeaters, points: w.repeat_social, text: `${label("repeat_social", repeaters)} (2+ posts)` });
  const personIds = new Set(mine.map((x) => x.personId).filter((x): x is string => !!x));
  const companyPeople = people.filter((p) => p.companyId === company.id);
  if (personIds.size >= 2) {
    lines.push({ key: "multiple_people", count: personIds.size, points: w.multiple_people, text: `${personIds.size} people from ${company.name} engaging` });
  }

  lines.sort((a, b) => b.points - a.points);
  const score = Math.min(100, Math.round(lines.reduce((t, l) => t + l.points, 0)));
  const excludedReason = exclusionFor(company, s);
  const category: Category = excludedReason ? "Excluded" : score >= s.thresholds.high ? "High" : score >= s.thresholds.medium ? "Medium" : "Low";
  const sessions7d = new Set(web.filter((x) => now - new Date(x.at).getTime() <= 7 * DAY).map((x) => x.sessionId ?? x.at.slice(0, 10))).size;
  const lastActivity = mine.reduce<string | undefined>((m, x) => (!m || x.at > m ? x.at : m), undefined);

  const explanation = lines.map((l) => `${l.text} (+${Math.round(l.points)})`);
  if (sessions7d) explanation.push(`${sessions7d} website session${sessions7d === 1 ? "" : "s"} in the last 7 days`);

  return {
    score,
    category,
    lines,
    explanation,
    counts,
    sessions7d,
    websiteVisits: web.length,
    socialEngagements: mine.length - web.length,
    peopleCount: Math.max(personIds.size, companyPeople.length),
    lastActivity,
    excludedReason,
  };
}

export function scoreAll(db: AgentDB, now = Date.now()) {
  return new Map(db.companies.map((c) => [c.id, scoreCompany(c, db.signals, db.people, db.settings, now)]));
}

// ---------- ICP fit (shown next to intent, used for prioritising) ----------
export interface FitLine {
  label: string;
  points: number;
  max: number;
  detail: string;
}

export function icpFit(c: AgentCompany, people: AgentPerson[], s: Settings): { score: number; lines: FitLine[] } {
  const icp = s.icp;
  const lines: FitLine[] = [];
  const ind = (c.industry ?? "").toLowerCase();
  const indHit = icp.industries.find((x) => x.trim() && ind.includes(x.trim().toLowerCase()));
  lines.push({ label: "Industry", max: 35, points: indHit ? 35 : 0, detail: c.industry ? (indHit ? `${c.industry} (target)` : `${c.industry} (not a target)`) : "Unknown" });

  const n = c.employees;
  const sizePts = n == null ? 0 : n >= icp.sizeMin && n <= icp.sizeMax ? 25 : n >= icp.sizeMin / 2 && n <= icp.sizeMax * 2 ? 12 : 0;
  lines.push({ label: "Company size", max: 25, points: sizePts, detail: n == null ? "Unknown" : `${n.toLocaleString("en-US")} employees` });

  const loc = (c.location ?? "").toLowerCase();
  const locHit = icp.locations.find((x) => x.trim() && loc.includes(x.trim().toLowerCase()));
  lines.push({ label: "Location", max: 20, points: locHit ? 20 : 0, detail: c.location ? (locHit ? `${c.location} (target)` : `${c.location} (not a target)`) : "Unknown" });

  const mine = people.filter((p) => p.companyId === c.id);
  const roleHit = mine.find((p) => icp.roles.some((r) => r.trim() && p.title.toLowerCase().includes(r.trim().toLowerCase())));
  lines.push({
    label: "Target role engaged",
    max: 20,
    points: roleHit ? 20 : mine.length ? 8 : 0,
    detail: roleHit ? `${roleHit.title}` : mine.length ? "People known, none in a target role" : "No people known yet",
  });
  return { score: lines.reduce((t, l) => t + l.points, 0), lines };
}
