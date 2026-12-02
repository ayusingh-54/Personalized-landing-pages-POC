import { newAgentId, normaliseDomain, upsertCompany, upsertPerson } from "./resolve";
import { scoreCompany } from "./scoring";
import { classifyPath } from "./seed";
import { audit, trimSignals } from "./store";
import type { AgentDB, Signal, SignalSource, SignalType } from "./types";

// Signal ingestion: website beacons, visitor-identification webhooks and social / newsletter
// CSV imports all end up as Signals grouped by company. Duplicates are dropped by dedupeKey.

export interface IngestResult {
  stored: boolean;
  duplicate?: boolean;
  companyId: string | null;
  match: "company" | "person" | "anonymous" | "uncertain";
  crossedHigh: boolean;
}

function addSignal(db: AgentDB, s: Omit<Signal, "id" | "createdAt">): boolean {
  if (db.signals.some((x) => x.dedupeKey === s.dedupeKey)) return false;
  db.signals.push({ ...s, id: newAgentId("sig"), createdAt: new Date().toISOString() });
  trimSignals(db);
  return true;
}

/** True when this change moved a company into the high-intent band and research should start. */
function crossed(db: AgentDB, companyId: string | null, before: string | undefined): boolean {
  if (!companyId) return false;
  const c = db.companies.find((x) => x.id === companyId)!;
  const after = scoreCompany(c, db.signals, db.people, db.settings);
  if (before !== "High" && after.category === "High" && db.settings.autoResearch && !c.autoTriggeredAt && !db.research.some((r) => r.companyId === companyId)) {
    c.autoTriggeredAt = new Date().toISOString();
    audit(db, "high_intent", `${c.name} reached ${after.score}: research and outreach drafts queued`);
    return true;
  }
  return false;
}

const categoryOf = (db: AgentDB, companyId: string | null) => {
  const c = companyId ? db.companies.find((x) => x.id === companyId) : undefined;
  return c ? scoreCompany(c, db.signals, db.people, db.settings).category : undefined;
};

// ---------------- website snippet ----------------
export interface WebEvent {
  site: string;
  vid: string;
  sid: string;
  url: string;
  path: string;
  title?: string;
  ref?: string;
  ts?: number;
  hint?: string | null; // mock provider only
}

export function ingestWebsite(db: AgentDB, ev: WebEvent, ctx: { demoBarDomain?: string } = {}): IngestResult {
  const now = new Date();
  const at = new Date(Math.min(ev.ts ?? now.getTime(), now.getTime())).toISOString();
  let visitor = db.visitors.find((v) => v.id === ev.vid);
  if (!visitor) {
    visitor = { id: ev.vid, companyId: null, match: "anonymous", provider: "none", confidence: 0, firstSeen: at, lastSeen: at };
    db.visitors.push(visitor);
  }
  visitor.lastSeen = at;

  // Mock identification provider (development / demo only). A real provider identifies
  // the company from the visitor's network and calls our webhook instead.
  // In the demo, "Browsing as" can switch company, so the latest hint wins.
  if (db.settings.identification.provider === "mock") {
    const domain = normaliseDomain(ctx.demoBarDomain) ?? normaliseDomain(ev.hint);
    const current = visitor.companyId ? db.companies.find((c) => c.id === visitor!.companyId)?.domain : undefined;
    if (domain && domain !== current) {
      const r = upsertCompany(db, domain, { source: "mock provider", confidence: 0.7 });
      if (r) {
        visitor.companyId = r.company.id;
        visitor.match = "company";
        visitor.provider = "mock provider";
        visitor.confidence = 0.7;
        visitor.identifiedAt = at;
        if (r.created) audit(db, "company_identified", `${domain} identified by the mock provider`);
        // attach this visitor's earlier anonymous page views
        for (const s of db.signals) if (s.visitorId === visitor!.id && !s.companyId) s.companyId = r.company.id;
      }
    }
  }

  const before = categoryOf(db, visitor.companyId);
  const bucket = Math.floor(new Date(at).getTime() / (30 * 60_000));
  const stored = addSignal(db, {
    companyId: visitor.companyId,
    personId: visitor.personId ?? null,
    visitorId: visitor.id,
    sessionId: ev.sid,
    source: "website",
    type: classifyPath(ev.path, db.settings),
    url: ev.url.slice(0, 500),
    title: (ev.title ?? ev.path).slice(0, 200),
    referrer: ev.ref?.slice(0, 300) || undefined,
    dedupeKey: `web|${visitor.id}|${ev.path}|${bucket}`,
    at,
  });
  return { stored, duplicate: !stored, companyId: visitor.companyId, match: visitor.match, crossedHigh: stored && crossed(db, visitor.companyId, before) };
}

// ---------------- visitor identification webhook ----------------
export interface Identification {
  provider: string;
  anonymousId?: string;
  domain?: string;
  companyName?: string;
  industry?: string;
  employees?: number;
  location?: string;
  person?: { name: string; title?: string; profileUrl?: string };
  pageUrl?: string;
  seenAt?: string;
  confidence: number;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.match(/\d[\d,]*/)?.[0].replace(/,/g, "") ?? NaN) : NaN; // "1,001-5,000" -> 1001
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Maps a provider payload onto our identification shape. Unknown fields are ignored. */
export function normaliseIdentification(provider: string, body: Record<string, unknown>): Identification {
  if (provider === "rb2b") {
    const name = [str(body["First Name"]), str(body["Last Name"])].filter(Boolean).join(" ");
    return {
      provider: "rb2b",
      domain: str(body["Website"]) ?? str(body["Business Email"]),
      companyName: str(body["Company Name"]),
      industry: str(body["Industry"]),
      employees: num(body["Employee Count"]),
      location: [str(body["City"]), str(body["State"])].filter(Boolean).join(", ") || undefined,
      person: name ? { name, title: str(body["Title"]), profileUrl: str(body["LinkedIn URL"]) } : undefined,
      pageUrl: str(body["Captured URL"]),
      seenAt: str(body["Seen At"]),
      confidence: name ? 0.8 : 0.6,
    };
  }
  // generic adapter: { anonymous_id, company: {domain, name, industry, employees, location}, person: {...}, page_url, seen_at, confidence }
  const company = (body.company ?? {}) as Record<string, unknown>;
  const person = (body.person ?? null) as Record<string, unknown> | null;
  const conf = typeof body.confidence === "number" ? Math.max(0, Math.min(1, body.confidence)) : 0.6;
  return {
    provider: str(body.provider) ?? provider,
    anonymousId: str(body.anonymous_id),
    domain: str(company.domain),
    companyName: str(company.name),
    industry: str(company.industry),
    employees: num(company.employees),
    location: str(company.location),
    person: person && str(person.name) ? { name: str(person.name)!, title: str(person.title), profileUrl: str(person.linkedin_url) } : undefined,
    pageUrl: str(body.page_url),
    seenAt: str(body.seen_at),
    confidence: conf,
  };
}

export function applyIdentification(db: AgentDB, id: Identification): IngestResult {
  const domain = normaliseDomain(id.domain);
  if (!domain || id.confidence < 0.3) {
    // Not enough to identify a company: keep the visitor anonymous / uncertain.
    const v = id.anonymousId ? db.visitors.find((x) => x.id === id.anonymousId) : undefined;
    if (v && !v.companyId) {
      v.match = "uncertain";
      v.provider = id.provider;
      v.confidence = id.confidence;
    }
    return { stored: false, companyId: null, match: v ? "uncertain" : "anonymous", crossedHigh: false };
  }
  const r = upsertCompany(db, domain, { name: id.companyName, industry: id.industry, employees: id.employees, location: id.location, source: id.provider, confidence: id.confidence })!;
  const before = categoryOf(db, r.company.id);
  if (r.created) audit(db, "company_identified", `${domain} identified by ${id.provider} (confidence ${Math.round(id.confidence * 100)}%)`);
  const person = id.person ? upsertPerson(db, { ...id.person, companyId: r.company.id, source: id.provider, confidence: id.confidence }) : undefined;

  const v = id.anonymousId ? db.visitors.find((x) => x.id === id.anonymousId) : undefined;
  if (v) {
    v.companyId = r.company.id;
    v.personId = person?.id;
    v.match = person ? "person" : "company";
    v.provider = id.provider;
    v.confidence = id.confidence;
    v.identifiedAt = new Date().toISOString();
    for (const s of db.signals) if (s.visitorId === v.id && !s.companyId) {
      s.companyId = r.company.id;
      s.personId = person?.id ?? null;
    }
  }
  let stored = false;
  if (id.pageUrl) {
    let path = "/";
    try {
      path = new URL(id.pageUrl).pathname;
    } catch {}
    const at = id.seenAt && !Number.isNaN(Date.parse(id.seenAt)) ? new Date(id.seenAt).toISOString() : new Date().toISOString();
    stored = addSignal(db, {
      companyId: r.company.id,
      personId: person?.id ?? null,
      source: "visitor-id",
      type: classifyPath(path, db.settings),
      url: id.pageUrl.slice(0, 500),
      title: path,
      sessionId: `${id.provider}-${at.slice(0, 10)}`,
      dedupeKey: `vid|${id.provider}|${domain}|${person?.id ?? ""}|${id.pageUrl}|${at.slice(0, 13)}`,
      at,
    });
  }
  return { stored, companyId: r.company.id, match: person ? "person" : "company", crossedHigh: crossed(db, r.company.id, before) };
}

// ---------------- CSV import (LinkedIn, Instagram, newsletter) ----------------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const ENGAGEMENT: Record<string, Record<string, SignalType>> = {
  linkedin: { like: "linkedin_like", reaction: "linkedin_like", comment: "linkedin_comment", repost: "linkedin_repost", share: "linkedin_repost", follow: "linkedin_follow", page_visit: "linkedin_page_visit", visit: "linkedin_page_visit", profile_visit: "linkedin_page_visit" },
  instagram: { like: "instagram_like", comment: "instagram_comment" },
  newsletter: { open: "newsletter_open", click: "newsletter_click", reply: "newsletter_reply" },
};

export const CSV_COLUMNS = ["platform", "date", "name", "title", "company", "company_domain", "profile_url", "engagement", "post_url", "post_title"];

export interface ImportReport {
  rows: number;
  imported: number;
  duplicates: number;
  matched: number;
  uncertain: number;
  unmatched: number;
  newCompanies: string[];
  errors: string[];
  crossedHigh: string[];
}

export function importEngagementCsv(db: AgentDB, text: string, defaultPlatform = "linkedin"): ImportReport {
  const report: ImportReport = { rows: 0, imported: 0, duplicates: 0, matched: 0, uncertain: 0, unmatched: 0, newCompanies: [], errors: [], crossedHigh: [] };
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) {
    report.errors.push("No data rows found. The first row must be a header.");
    return report;
  }
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const col = (r: string[], ...names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i >= 0 && r[i]?.trim()) return r[i].trim();
    }
    return undefined;
  };
  const before = new Map(db.companies.map((c) => [c.id, scoreCompany(c, db.signals, db.people, db.settings).category]));

  for (const [n, r] of rows.slice(1).entries()) {
    report.rows++;
    const line = n + 2;
    const platform = (col(r, "platform", "source") ?? defaultPlatform).toLowerCase();
    const engagement = (col(r, "engagement", "engagement_type", "action", "type") ?? "").toLowerCase().replace(/\s+/g, "_");
    const type = ENGAGEMENT[platform]?.[engagement];
    const name = col(r, "name", "full_name", "person");
    if (!ENGAGEMENT[platform]) {
      report.errors.push(`Row ${line}: unknown platform "${platform}" (use linkedin, instagram or newsletter)`);
      continue;
    }
    if (!type) {
      report.errors.push(`Row ${line}: unknown ${platform} engagement "${engagement}" (use ${Object.keys(ENGAGEMENT[platform]).join(", ")})`);
      continue;
    }
    if (!name) {
      report.errors.push(`Row ${line}: missing name`);
      continue;
    }
    const dateRaw = col(r, "date", "timestamp", "engaged_at");
    const at = dateRaw && !Number.isNaN(Date.parse(dateRaw)) ? new Date(Math.min(Date.parse(dateRaw), Date.now())).toISOString() : new Date().toISOString();
    const domain = normaliseDomain(col(r, "company_domain", "domain", "email", "website"));
    const companyName = col(r, "company", "company_name");
    const source: SignalSource = platform as SignalSource;

    let companyId: string | null = null;
    if (domain) {
      const res = upsertCompany(db, domain, { name: companyName, source: `${platform} csv`, confidence: 0.8 })!;
      companyId = res.company.id;
      if (res.created) report.newCompanies.push(res.company.name);
    }
    const person = upsertPerson(db, { name, title: col(r, "title", "job_title", "designation"), profileUrl: col(r, "profile_url", "linkedin_url", "url"), companyId, companyName, source: `${platform} csv`, confidence: domain ? 0.8 : 0.4 });
    if (person.companyId) report.matched++;
    else if (person.possibleCompanyId) report.uncertain++;
    else report.unmatched++;

    const post = col(r, "post_url", "post", "issue") ?? "";
    const ok = addSignal(db, {
      companyId: person.companyId,
      personId: person.id,
      source,
      type,
      url: post || undefined,
      title: col(r, "post_title", "issue_title", "post") ?? post ?? undefined,
      dedupeKey: `${platform}|${person.id}|${type}|${post || at.slice(0, 10)}`,
      at,
    });
    if (ok) report.imported++;
    else report.duplicates++;
  }

  for (const c of db.companies) {
    if (crossed(db, c.id, before.get(c.id))) report.crossedHigh.push(c.id);
  }
  audit(db, "csv_import", `${report.imported} engagements imported (${report.duplicates} duplicates, ${report.uncertain} uncertain, ${report.errors.length} errors)`);
  return report;
}
