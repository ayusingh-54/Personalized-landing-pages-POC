import type { IndustryOrOther } from "./content";

export type Status = "watching" | "generating" | "ready" | "failed";

export interface Enrichment {
  name: string;
  domain: string;
  logoUrl: string;
  description: string;
  industry: IndustryOrOther;
  homepageTitle?: string;
  homepageExcerpt?: string;
  source: "live" | "cache";
  fetchedAt: string;
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  /** Offline fallback used when the homepage can't be fetched. */
  profile?: { description: string; industry: IndustryOrOther };
  status: Status;
  enrichment?: Enrichment;
  pageSlug?: string;
  highIntentAt?: string;
  progress?: { step: string; at: string }[];
  error?: string;
  addedLive?: boolean;
}

export interface VisitEvent {
  id: string;
  companyId: string;
  sessionId: string;
  path: string;
  at: string;
}

export interface PainPoint {
  title: string;
  detail: string;
}

export interface PageContent {
  industry: IndustryOrOther;
  companySummary: string;
  headline: string;
  subheadline: string;
  painPoints: PainPoint[];
  caseStudies: { id: string; whyRelevant: string }[];
  selectionReason: string;
}

export interface GroundingCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface GroundingReport {
  passed: boolean;
  checks: GroundingCheck[];
  figuresUsed: { figure: string; source: string }[];
}

export interface LandingPage {
  slug: string;
  companyId: string;
  createdAt: string;
  writer: "claude" | "rules" | "pre-generated";
  model?: string;
  attempts: number;
  content: PageContent;
  grounding: GroundingReport;
  enrichment: Enrichment;
  booking?: { slot: string; name: string; at: string };
}

export interface Notification {
  id: string;
  companyId: string;
  kind: "page_ready" | "call_booked" | "failed";
  message: string;
  url?: string;
  at: string;
  slack: "sent" | "not_configured" | "failed";
}

export interface DB {
  version: number;
  companies: Company[];
  events: VisitEvent[];
  pages: LandingPage[];
  notifications: Notification[];
}
