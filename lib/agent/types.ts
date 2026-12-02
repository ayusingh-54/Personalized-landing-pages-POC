// Data model for the Buyer Intent Agent. One workspace (single business) per deployment
// in this POC. Every record carries `demo: true` when it came from the sample dataset, so
// sample data is always labelled and can be removed in one click.

export type SignalSource = "website" | "linkedin" | "instagram" | "newsletter" | "visitor-id";

export const SIGNAL_TYPES = [
  "page_view",
  "pricing_view",
  "product_view",
  "case_study_view",
  "contact_view",
  "linkedin_like",
  "linkedin_comment",
  "linkedin_repost",
  "linkedin_follow",
  "linkedin_page_visit",
  "instagram_like",
  "instagram_comment",
  "newsletter_open",
  "newsletter_click",
  "newsletter_reply",
] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

/** Derived, company-level boosts (not stored as signals). */
export const DERIVED = ["repeat_visit", "repeat_social", "multiple_people"] as const;
export type DerivedType = (typeof DERIVED)[number];
export type WeightKey = SignalType | DerivedType;

/** How we know which company (or person) is behind activity. */
export type MatchKind = "company" | "person" | "anonymous" | "uncertain";

export interface AgentCompany {
  id: string;
  domain: string;
  name: string;
  industry?: string;
  employees?: number;
  location?: string;
  description?: string;
  logoUrl?: string;
  idSource: string; // e.g. "mock provider", "rb2b", "csv import", "demo seed"
  idConfidence: number; // 0..1
  createdAt: string;
  updatedAt: string;
  enrichedAt?: string;
  autoTriggeredAt?: string; // when crossing the high-intent threshold triggered research
  demo?: boolean;
}

export interface AgentPerson {
  id: string;
  companyId: string | null;
  /** Set when the only evidence is a company name: needs the owner to confirm. */
  possibleCompanyId?: string;
  companyName?: string; // as given by the source
  name: string;
  title: string;
  profileUrl?: string;
  location?: string;
  source: string; // "linkedin csv", "team page", "rb2b", ...
  confidence: number;
  createdAt: string;
  demo?: boolean;
}

export interface Visitor {
  id: string; // anonymous visitor id from the snippet
  companyId: string | null;
  personId?: string;
  match: MatchKind;
  provider: string;
  confidence: number;
  identifiedAt?: string;
  firstSeen: string;
  lastSeen: string;
}

export interface Signal {
  id: string;
  companyId: string | null;
  personId: string | null;
  visitorId?: string;
  sessionId?: string;
  source: SignalSource;
  type: SignalType;
  url?: string;
  title?: string; // page title, post title or newsletter issue
  referrer?: string;
  dedupeKey: string;
  at: string;
  createdAt: string;
  demo?: boolean;
}

export interface Research {
  companyId: string;
  by: "claude" | "rules";
  model?: string;
  attempts: number;
  issues?: string[];
  company_summary: string;
  industry: string;
  likely_pain_points: string[];
  business_opportunities: string[];
  recommended_person: { personId?: string; name: string; designation: string; profile_url: string; confidence: "high" | "medium" | "low"; basis: string } | null;
  why_now: string;
  recommended_case_study: string;
  priority: "high" | "medium" | "low";
  research_sources: { id: string; url: string; label: string }[];
  researchedAt: string;
}

export type OutreachStatus = "draft" | "approved" | "rejected" | "contacted";
export type Outcome = "replied" | "meeting_booked" | "not_interested" | "no_response" | "converted";
export const OUTCOMES: Outcome[] = ["replied", "meeting_booked", "not_interested", "no_response", "converted"];
export const POSITIVE: Outcome[] = ["replied", "meeting_booked", "converted"];

export interface Outreach {
  id: string;
  companyId: string;
  personId?: string;
  kind: "email" | "linkedin";
  subject?: string;
  body: string;
  by: "claude" | "rules";
  checks: { label: string; ok: boolean; detail: string }[];
  status: OutreachStatus;
  outcome?: Outcome;
  notes?: string;
  landingPageSlug?: string;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
}

export interface Snapshot {
  date: string; // YYYY-MM-DD
  scores: Record<string, number>;
}

export interface Digest {
  id: string;
  at: string;
  trigger: "cron" | "manual";
  items: { companyId: string; name: string; score: number }[];
  text: string;
  slack: "sent" | "not_configured" | "failed";
  email: "sent" | "not_configured" | "failed";
}

export interface AuditEntry {
  at: string;
  action: string;
  detail: string;
}

export interface Settings {
  business: { name: string; website: string; product: string; valueProp: string };
  icp: {
    industries: string[];
    sizeMin: number;
    sizeMax: number;
    roles: string[];
    locations: string[];
    excludedIndustries: string[];
    excluded: { domain: string; reason: string }[];
  };
  weights: Record<WeightKey, number>;
  halfLifeDays: number;
  thresholds: { high: number; medium: number };
  pagePatterns: { pricing: string; contact: string; caseStudy: string; product: string };
  identification: { provider: "mock" | "webhook-only" };
  notifications: { slack: boolean; email: boolean; emailTo: string; deliveryHourUtc: number };
  autoResearch: boolean;
  siteKey: string;
}

export interface AgentDB {
  version: 1;
  settings: Settings;
  companies: AgentCompany[];
  people: AgentPerson[];
  visitors: Visitor[];
  signals: Signal[];
  snapshots: Snapshot[];
  research: Research[];
  outreach: Outreach[];
  digests: Digest[];
  audit: AuditEntry[];
  /** Weight changes the owner applied from the insights page. */
  weightHistory: { at: string; key: WeightKey; from: number; to: number; reason: string }[];
}
