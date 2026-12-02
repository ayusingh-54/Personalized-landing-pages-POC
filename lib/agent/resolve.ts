import type { AgentCompany, AgentDB, AgentPerson } from "./types";

// Company resolution. Rules:
// - A company is keyed by its normalised domain. Domains are the only automatic merge key.
// - A company *name* alone never merges anything: a person who only gives a company name
//   gets a "possible match" that the owner confirms or rejects.
// - People are matched by profile URL first, then by name within the same company.

export const newAgentId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function normaliseDomain(input: string | undefined | null): string | null {
  if (!input) return null;
  let d = input.trim().toLowerCase();
  if (!d) return null;
  if (d.includes("@")) d = d.split("@").pop()!; // email address
  d = d.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/^www\./, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return null;
  // Free-mail and social domains say nothing about the employer.
  if (/^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|aol|proton|protonmail|gmx|mail)\.[a-z.]+$/.test(d)) return null;
  if (/^(linkedin|instagram|facebook|twitter|x)\.com$/.test(d)) return null;
  return d;
}

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(inc|llc|ltd|limited|corp|corporation|co|company|gmbh|plc|group|holdings)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export const nameFromDomain = (domain: string) =>
  domain
    .split(".")[0]
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** Finds or creates the company for a domain. Returns it plus whether it was created. */
export function upsertCompany(
  db: AgentDB,
  domainInput: string,
  info: Partial<Pick<AgentCompany, "name" | "industry" | "employees" | "location" | "description">> & { source: string; confidence: number; demo?: boolean },
): { company: AgentCompany; created: boolean } | null {
  const domain = normaliseDomain(domainInput);
  if (!domain) return null;
  const now = new Date().toISOString();
  const existing = db.companies.find((c) => c.domain === domain);
  if (existing) {
    // fill gaps, never overwrite known values with provider guesses
    existing.name = existing.name || info.name || nameFromDomain(domain);
    existing.industry ??= info.industry;
    existing.employees ??= info.employees;
    existing.location ??= info.location;
    existing.description ??= info.description;
    if (info.confidence > existing.idConfidence) {
      existing.idConfidence = info.confidence;
      existing.idSource = info.source;
    }
    existing.updatedAt = now;
    return { company: existing, created: false };
  }
  const company: AgentCompany = {
    id: newAgentId("co"),
    domain,
    name: info.name?.trim() || nameFromDomain(domain),
    industry: info.industry,
    employees: info.employees,
    location: info.location,
    description: info.description,
    idSource: info.source,
    idConfidence: info.confidence,
    createdAt: now,
    updatedAt: now,
    demo: info.demo,
  };
  db.companies.push(company);
  return { company, created: true };
}

/** Finds or creates a person. Company is set only from a domain-backed match. */
export function upsertPerson(
  db: AgentDB,
  p: { name: string; title?: string; profileUrl?: string; location?: string; companyId: string | null; companyName?: string; source: string; confidence: number; demo?: boolean },
): AgentPerson {
  const url = p.profileUrl?.trim().replace(/\/+$/, "").toLowerCase();
  let person =
    (url && db.people.find((x) => x.profileUrl?.toLowerCase().replace(/\/+$/, "") === url)) ||
    db.people.find((x) => x.name.toLowerCase() === p.name.trim().toLowerCase() && (x.companyId ?? x.companyName) === (p.companyId ?? p.companyName));
  if (person) {
    person.title ||= p.title ?? "";
    person.profileUrl ??= p.profileUrl;
    if (!person.companyId && p.companyId) {
      person.companyId = p.companyId;
      delete person.possibleCompanyId;
    }
    return person;
  }
  person = {
    id: newAgentId("p"),
    companyId: p.companyId,
    companyName: p.companyName,
    name: p.name.trim(),
    title: p.title?.trim() ?? "",
    profileUrl: p.profileUrl,
    location: p.location,
    source: p.source,
    confidence: p.confidence,
    createdAt: new Date().toISOString(),
    demo: p.demo,
  };
  // Name-only company: suggest a match, never apply it automatically.
  if (!p.companyId && p.companyName) {
    const key = normaliseName(p.companyName);
    const candidate = key && db.companies.find((c) => normaliseName(c.name) === key);
    if (candidate) person.possibleCompanyId = candidate.id;
  }
  db.people.push(person);
  return person;
}

/** Owner confirmed a possible company match: link the person and move their signals. */
export function confirmPersonCompany(db: AgentDB, personId: string, companyId: string) {
  const person = db.people.find((p) => p.id === personId);
  if (!person) throw new Error("Unknown person");
  person.companyId = companyId;
  person.confidence = Math.max(person.confidence, 0.8);
  delete person.possibleCompanyId;
  for (const s of db.signals) if (s.personId === personId && !s.companyId) s.companyId = companyId;
}
