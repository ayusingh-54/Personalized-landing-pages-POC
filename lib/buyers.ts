import { rankCaseStudies } from "./rules-writer";
import { buildEngagementEvents, FIRMS, PEOPLE, personById, type EngagementEvent, type EngagementType, type Firm } from "./engagement-data";
import { ICP, mapIndustry, personaOf, scoreFit, type FitCriterion, type Persona } from "./icp";
import { scoreEvents } from "./scoring";
import type { DB } from "./types";

// Deterministic part of the Buyer Finder: joins newsletter, LinkedIn and website
// signals per company, scores engagement and ICP fit, and tiers the result.

export const POINTS: Record<EngagementType, number> = {
  newsletter_open: 1,
  newsletter_click: 3,
  newsletter_reply: 8,
  linkedin_like: 1,
  linkedin_comment: 4,
  linkedin_repost: 3,
  linkedin_follow: 2,
  linkedin_profile_visit: 3,
};
const PRICING_CLICK_BONUS = 5;

export const FIT_FLOOR = 60;
export const TIER_RULES = [
  { tier: "Hot", rule: "Buyer score 75+" },
  { tier: "Warm", rule: "Buyer score 58 to 74" },
  { tier: "Nurture", rule: "Good fit, not engaged enough yet" },
  { tier: "Poor fit", rule: `ICP fit under ${FIT_FLOOR}, however engaged` },
];

const recencyWeight = (daysAgo: number) => (daysAgo <= 14 ? 1 : daysAgo <= 30 ? 0.6 : 0.3);

export const ENGAGEMENT_RULES = [
  { label: "Newsletter open", points: "+1" },
  { label: "Newsletter link click", points: "+3 (pricing link +8)" },
  { label: "Newsletter reply", points: "+8" },
  { label: "LinkedIn like / follow", points: "+1 / +2" },
  { label: "LinkedIn comment / repost", points: "+4 / +3" },
  { label: "LinkedIn page visit", points: "+3" },
  { label: "Website visit score", points: "counts half" },
  { label: "Each extra person engaging", points: "+5" },
  { label: "Active on 2+ channels", points: "+10" },
  { label: "Older than 14 / 30 days", points: "×0.6 / ×0.3" },
];

export type Tier = "Hot" | "Warm" | "Nurture" | "Poor fit";

export interface PersonSummary {
  id: string;
  name: string;
  title: string;
  persona: Persona;
  points: number;
  actions: string;
}

export interface Candidate {
  firmId: string;
  name: string;
  domain: string;
  industry: string;
  mappedIndustry: string;
  employees: number;
  region: string;
  ats: string; // current hiring system (ATS or HRIS)
  description: string;
  fit: { score: number; criteria: FitCriterion[] };
  engagement: {
    score: number;
    raw: number;
    byChannel: { newsletter: number; linkedin: number; website: number };
    counts: Partial<Record<EngagementType, number>>;
    pricingClicks: number;
    people: PersonSummary[];
    lastActiveDays: number;
    channels: string[];
  };
  buyerScore: number;
  tier: Tier;
  signals: string[];
  leadCaseStudy: string;
}

export interface Excluded {
  name: string;
  reason: string;
  engagement: number;
}

const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w === "person" ? "people" : `${w}s`}`;

function describeActions(evts: EngagementEvent[]): string {
  const c = (t: EngagementType) => evts.filter((e) => e.type === t).length;
  const parts: string[] = [];
  if (c("newsletter_open")) parts.push(`opened ${plural(c("newsletter_open"), "newsletter")}`);
  const pricing = evts.filter((e) => e.type === "newsletter_click" && e.topic === "pricing").length;
  const other = c("newsletter_click") - pricing;
  if (pricing) parts.push(`clicked the pricing link ${pricing}×`);
  if (other) parts.push(`clicked ${plural(other, "other link")}`);
  if (c("newsletter_reply")) parts.push(`replied to ${plural(c("newsletter_reply"), "newsletter")}`);
  if (c("linkedin_profile_visit")) parts.push(`visited our LinkedIn page ${c("linkedin_profile_visit")}×`);
  if (c("linkedin_comment")) parts.push(`left ${plural(c("linkedin_comment"), "comment")}`);
  if (c("linkedin_repost")) parts.push(`reposted ${c("linkedin_repost")}×`);
  if (c("linkedin_like")) parts.push(`liked ${plural(c("linkedin_like"), "post")}`);
  if (c("linkedin_follow")) parts.push("followed our page");
  return parts.join(", ");
}

export function analyseBuyers(db: DB, now = Date.now()) {
  const events = buildEngagementEvents(now);
  const daysAgo = (iso: string) => Math.max(0, (now - new Date(iso).getTime()) / 86_400_000);
  const candidates: Candidate[] = [];
  const excluded: Excluded[] = [];

  // individuals with no company
  for (const person of PEOPLE.filter((x) => !x.firmId)) {
    const pts = events.filter((e) => e.personId === person.id).reduce((s, e) => s + POINTS[e.type], 0);
    excluded.push({ name: `${person.name} (${person.title})`, reason: ICP.exclude.person.test(person.title) ? "Student or job seeker, no company" : "Individual, no company", engagement: pts });
  }

  for (const firm of FIRMS) {
    const evts = events.filter((e) => e.firmId === firm.id);
    const people = PEOPLE.filter((x) => x.firmId === firm.id && !ICP.exclude.person.test(x.title));
    const engagedPeople = people.filter((x) => evts.some((e) => e.personId === x.id));

    // per-person points with recency
    const personPts = (id: string) =>
      evts
        .filter((e) => e.personId === id)
        .reduce((s, e) => s + (POINTS[e.type] + (e.type === "newsletter_click" && e.topic === "pricing" ? PRICING_CLICK_BONUS : 0)) * recencyWeight(daysAgo(e.at)), 0);
    const byChannel = { newsletter: 0, linkedin: 0, website: 0 };
    for (const e of evts) {
      const pts = (POINTS[e.type] + (e.type === "newsletter_click" && e.topic === "pricing" ? PRICING_CLICK_BONUS : 0)) * recencyWeight(daysAgo(e.at));
      byChannel[e.channel] += pts;
    }
    // website signal if this company is also being tracked on the site
    const tracked = db.companies.find((c) => c.domain === firm.domain || c.id === firm.id);
    if (tracked) byChannel.website = scoreEvents(db.events.filter((e) => e.companyId === tracked.id)).score / 2;

    const channels = (Object.keys(byChannel) as (keyof typeof byChannel)[]).filter((k) => byChannel[k] > 0);
    const raw = byChannel.newsletter + byChannel.linkedin + byChannel.website + 5 * Math.max(0, engagedPeople.length - 1) + (channels.length >= 2 ? 10 : 0);
    const engagementScore = Math.min(100, Math.round(raw * 1.5));

    const flag = firm.flags?.[0];
    if (flag) {
      excluded.push({ name: firm.name, reason: ICP.exclude.flags[flag], engagement: engagementScore });
      continue;
    }
    if (!evts.length) continue;

    const fit = scoreFit(firm, engagedPeople);
    const buyerScore = Math.round(0.5 * fit.score + 0.5 * engagementScore);
    const tier: Tier = fit.score < FIT_FLOOR ? "Poor fit" : buyerScore >= 75 ? "Hot" : buyerScore >= 58 ? "Warm" : "Nurture";

    const counts: Partial<Record<EngagementType, number>> = {};
    for (const e of evts) counts[e.type] = (counts[e.type] ?? 0) + 1;
    const pricingClicks = evts.filter((e) => e.type === "newsletter_click" && e.topic === "pricing").length;
    const lastActiveDays = Math.round(Math.min(...evts.map((e) => daysAgo(e.at))));

    const peopleSummary: PersonSummary[] = engagedPeople
      .map((x) => ({ id: x.id, name: x.name, title: x.title, persona: personaOf(x.title), points: Math.round(personPts(x.id)), actions: describeActions(evts.filter((e) => e.personId === x.id)) }))
      .sort((a, b) => b.points - a.points);

    const signals: string[] = [];
    if (pricingClicks) signals.push(`Pricing link clicked ${pricingClicks}× in the newsletter`);
    if (counts.newsletter_reply) signals.push(`Replied to the newsletter ${counts.newsletter_reply}×`);
    if (counts.linkedin_profile_visit) signals.push(`${counts.linkedin_profile_visit} visits to our LinkedIn page`);
    if (engagedPeople.length > 1) signals.push(`${engagedPeople.length} people engaging (buying committee forming)`);
    if (peopleSummary.some((x) => x.persona === "decision-maker")) signals.push("A talent or HR decision-maker is engaging");
    if (byChannel.website > 0) signals.push("Also visiting our website");
    if (lastActiveDays <= 3) signals.push("Active in the last 3 days");

    const mapped = mapIndustry(firm.industry);
    candidates.push({
      firmId: firm.id,
      name: firm.name,
      domain: firm.domain,
      industry: firm.industry,
      mappedIndustry: mapped,
      employees: firm.employees,
      region: firm.region,
      ats: firm.ats,
      description: firm.description,
      fit,
      engagement: { score: engagementScore, raw: Math.round(raw), byChannel: { newsletter: Math.round(byChannel.newsletter), linkedin: Math.round(byChannel.linkedin), website: Math.round(byChannel.website) }, counts, pricingClicks, people: peopleSummary, lastActiveDays, channels },
      buyerScore,
      tier,
      signals,
      leadCaseStudy: rankCaseStudies(mapped, [], firm.description)[0].id,
    });
  }

  const order: Record<Tier, number> = { Hot: 0, Warm: 1, Nurture: 2, "Poor fit": 3 };
  candidates.sort((a, b) => order[a.tier] - order[b.tier] || b.buyerScore - a.buyerScore);
  excluded.sort((a, b) => b.engagement - a.engagement);
  return { candidates, excluded, eventCount: events.length, events };
}

/** Numbers the agent may cite for one company: its counts, scores, size, recency. */
export function allowedNumbers(c: Candidate): Set<string> {
  const nums = new Set<string>();
  const add = (n: number) => {
    nums.add(String(n));
    nums.add(n.toLocaleString("en-US").replace(/,/g, ""));
  };
  Object.values(c.engagement.counts).forEach((n) => add(n ?? 0));
  [c.engagement.pricingClicks, c.engagement.people.length, c.engagement.lastActiveDays, c.employees, c.fit.score, c.engagement.score, c.buyerScore, c.engagement.channels.length].forEach(add);
  // per-person action counts, as written in their action summaries
  for (const x of c.engagement.people) for (const m of x.actions.match(/\d+/g) ?? []) nums.add(m);
  for (const s of c.signals) for (const m of s.match(/\d+/g) ?? []) nums.add(m);
  for (const m of c.description.match(/\d+/g) ?? []) nums.add(m);
  for (const m of `${c.ats} ${c.region}`.match(/\d+/g) ?? []) nums.add(m); // e.g. "Workday", "SuccessFactors"
  return nums;
}

export function rulesSummary(c: Candidate): { summary: string; nextStep: string; contactId: string } {
  const top = c.engagement.people[0];
  const contact = c.engagement.people.find((x) => x.persona === "decision-maker") ?? top;
  const channels = c.engagement.channels.map((x) => (x === "linkedin" ? "LinkedIn" : x)).join(" and ");
  const summary = `${plural(c.engagement.people.length, "person")} engaging on ${channels}. ${top.name} (${top.title}) ${top.actions}.`;
  const nextStep =
    c.tier === "Poor fit"
      ? "Keep in the newsletter; not a sales priority."
      : c.tier === "Nurture"
        ? `Keep nurturing; reach out if ${contact.name.split(" ")[0]} engages again.`
        : `Email ${contact.name.split(" ")[0]} with a personalised page and offer a short call.`;
  return { summary, nextStep, contactId: contact.id };
}

export { personById };
