import { baseUrl as base } from "../base-url";
import { enrichCompany } from "../enrich";
import { mapIndustry } from "../icp";
import { mutate } from "../store";
import { buildDigest, deliverDigest, recordDigest, takeSnapshot } from "./digest";
import { applyIdentification, importEngagementCsv } from "./ingest";
import { analyseOutcomes } from "./insights";
import { checkOutreach, generateOutreach } from "./outreach";
import { pageFor, runGeneration, setPublished, startPage } from "./pages";
import { confirmPersonCompany, normaliseDomain, upsertCompany } from "./resolve";
import { runResearch } from "./research";
import { addDemoData, removeDemoData } from "./seed";
import { audit, mutateAgent, readAgent } from "./store";
import { OUTCOMES, type Outcome, type OutreachStatus, type Settings, type WeightKey } from "./types";


/** Fills logo, description and industry for a real company from its homepage. */
export async function enrichAgentCompany(companyId: string) {
  const db = await readAgent();
  const c = db.companies.find((x) => x.id === companyId);
  if (!c || c.demo || c.enrichedAt) return;
  const e = await enrichCompany({ id: c.id, name: c.name, domain: c.domain, status: "watching", profile: c.description ? { description: c.description, industry: mapIndustry(c.industry ?? "") } : undefined });
  await mutateAgent((d) => {
    const co = d.companies.find((x) => x.id === companyId);
    if (!co) return;
    co.logoUrl = e.logoUrl;
    if (e.source === "live") {
      co.description ??= e.description;
      if (!co.industry && e.industry !== "Other") co.industry = e.industry;
    }
    co.enrichedAt = new Date().toISOString();
  });
}

async function makePage(companyId: string) {
  const legacyId = await startPage(companyId);
  await runGeneration(legacyId);
  const { page, error } = await pageFor(companyId);
  if (!page) throw new Error(error ?? "Page generation failed");
  await mutateAgent((d) => audit(d, "page_draft", `Draft landing page for ${d.companies.find((c) => c.id === companyId)?.name}: /for/${page.slug}`));
  return page;
}

/** High-intent trigger: enrich → research → draft page → outreach drafts. Nothing is sent or published. */
export async function autoPipeline(companyId: string) {
  try {
    await enrichAgentCompany(companyId);
    await runResearch(companyId);
    const page = await makePage(companyId).catch(() => undefined);
    await generateOutreach(companyId, page ? { landingPageUrl: `${base()}/for/${page.slug}`, landingPageSlug: page.slug } : {});
  } catch (err) {
    await mutateAgent((d) => audit(d, "pipeline_error", `${companyId}: ${(err as Error).message.slice(0, 200)}`));
  }
}

type Body = Record<string, unknown>;
const s = (b: Body, k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");

export async function handleAction(action: string, b: Body, defer: (fn: () => Promise<unknown>) => void = (fn) => void fn()): Promise<unknown> {
  switch (action) {
    case "research":
      await enrichAgentCompany(s(b, "companyId"));
      return runResearch(s(b, "companyId"));
    case "outreach": {
      const { page } = await pageFor(s(b, "companyId"));
      return generateOutreach(s(b, "companyId"), page ? { landingPageUrl: `${base()}/for/${page.slug}`, landingPageSlug: page.slug } : {});
    }
    case "page":
      return makePage(s(b, "companyId"));
    case "publish_page": {
      await setPublished(s(b, "companyId"), b.published === true);
      await mutateAgent((d) => audit(d, b.published ? "page_published" : "page_unpublished", s(b, "companyId")));
      return { ok: true };
    }
    case "run_all":
      await autoPipeline(s(b, "companyId"));
      return { ok: true };

    case "outreach_update":
      return mutateAgent((d) => {
        const o = d.outreach.find((x) => x.id === s(b, "id"));
        if (!o) throw new Error("Unknown draft");
        const c = d.companies.find((x) => x.id === o.companyId)!;
        if (typeof b.body === "string" || typeof b.subject === "string") {
          if (o.status !== "draft") throw new Error("Only drafts can be edited");
          o.body = typeof b.body === "string" ? b.body.slice(0, 3000) : o.body;
          if (typeof b.subject === "string") o.subject = b.subject.slice(0, 120);
          const r = d.research.find((x) => x.companyId === o.companyId);
          const person = d.people.find((p) => p.id === o.personId);
          o.checks = checkOutreach(o, { caseStudyId: r?.recommended_case_study ?? "", contactName: person?.name ?? r?.recommended_person?.name, otherNames: d.companies.filter((x) => x.id !== c.id).map((x) => x.name), companyName: c.name, kind: o.kind, pageUrl: o.landingPageSlug ? `${base()}/for/${o.landingPageSlug}` : undefined });
          o.updatedAt = new Date().toISOString();
          audit(d, "draft_edited", `${c.name} ${o.kind}`);
        }
        const status = s(b, "status") as OutreachStatus;
        if (status) {
          const allowed: Record<OutreachStatus, OutreachStatus[]> = { draft: ["approved", "rejected"], approved: ["contacted", "draft"], rejected: ["draft"], contacted: [] };
          if (!allowed[o.status].includes(status)) throw new Error(`Cannot move a ${o.status} draft to ${status}`);
          if (status === "approved" && o.checks.some((x) => !x.ok)) throw new Error("Fix the failing checks before approving");
          o.status = status;
          o.updatedAt = new Date().toISOString();
          audit(d, `draft_${status}`, `${c.name} ${o.kind}`);
        }
        const outcome = s(b, "outcome") as Outcome;
        if (outcome) {
          if (!OUTCOMES.includes(outcome)) throw new Error("Unknown outcome");
          if (o.status !== "contacted") throw new Error("Mark the draft as contacted first");
          o.outcome = outcome;
          o.notes = s(b, "notes").slice(0, 500) || o.notes;
          o.updatedAt = new Date().toISOString();
          audit(d, "outcome", `${c.name}: ${outcome}`);
        }
        return o;
      });

    case "confirm_person":
      return mutateAgent((d) => {
        confirmPersonCompany(d, s(b, "personId"), s(b, "companyId"));
        audit(d, "match_confirmed", `${s(b, "personId")} → ${s(b, "companyId")}`);
      });
    case "reject_person":
      return mutateAgent((d) => {
        const p = d.people.find((x) => x.id === s(b, "personId"));
        if (p) delete p.possibleCompanyId;
        audit(d, "match_rejected", s(b, "personId"));
      });

    case "import_csv": {
      const text = s(b, "text");
      if (text.length > 1_000_000) throw new Error("File too large (1 MB max)");
      const report = await mutateAgent((d) => importEngagementCsv(d, text, s(b, "platform") || "linkedin"));
      for (const id of report.crossedHigh) defer(() => autoPipeline(id));
      return report;
    }
    case "add_company": {
      const domain = normaliseDomain(s(b, "domain"));
      if (!domain) throw new Error("Enter a valid company domain");
      const r = await mutateAgent((d) => {
        const res = upsertCompany(d, domain, { name: s(b, "name") || undefined, source: "added manually", confidence: 1 })!;
        audit(d, "company_added", domain);
        return res.company;
      });
      await enrichAgentCompany(r.id);
      return r;
    }
    case "test_identify": {
      // Exercises the identification path with a labelled test provider (no real provider needed).
      const r = await mutateAgent((d) =>
        applyIdentification(d, { provider: "test webhook (manual)", domain: s(b, "domain"), companyName: s(b, "name") || undefined, pageUrl: `${base()}${s(b, "path") || "/pricing"}`, confidence: 0.75 }),
      );
      if (r.companyId) await enrichAgentCompany(r.companyId);
      if (r.crossedHigh && r.companyId) defer(() => autoPipeline(r.companyId!));
      return r;
    }
    case "delete_company":
      // the draft landing page lives in the page generator's store
      await mutate((ldb) => {
        const lid = `agent-${s(b, "companyId")}`;
        ldb.companies = ldb.companies.filter((x) => x.id !== lid);
        ldb.pages = ldb.pages.filter((p) => p.companyId !== lid);
        ldb.notifications = ldb.notifications.filter((n) => n.companyId !== lid);
      });
      return mutateAgent((d) => {
        const id = s(b, "companyId");
        const c = d.companies.find((x) => x.id === id);
        if (!c) throw new Error("Unknown company");
        d.companies = d.companies.filter((x) => x.id !== id);
        const people = new Set(d.people.filter((p) => p.companyId === id).map((p) => p.id));
        d.people = d.people.filter((p) => !people.has(p.id));
        d.signals = d.signals.filter((x) => x.companyId !== id && !(x.personId && people.has(x.personId)));
        d.visitors = d.visitors.filter((v) => v.companyId !== id);
        d.research = d.research.filter((r) => r.companyId !== id);
        d.outreach = d.outreach.filter((o) => o.companyId !== id);
        for (const snap of d.snapshots) delete snap.scores[id];
        audit(d, "company_deleted", `${c.domain}: company, people, signals, research and drafts deleted`);
      });

    case "settings":
      return mutateAgent((d) => {
        const next = b.settings as Partial<Settings>;
        const cur = d.settings;
        if (next.business) cur.business = { ...cur.business, ...next.business };
        if (next.icp) cur.icp = { ...cur.icp, ...next.icp };
        if (next.thresholds) cur.thresholds = { high: Math.max(1, Number(next.thresholds.high) || 70), medium: Math.max(1, Number(next.thresholds.medium) || 40) };
        if (next.halfLifeDays) cur.halfLifeDays = Math.max(1, Math.min(90, Number(next.halfLifeDays)));
        if (next.pagePatterns) cur.pagePatterns = { ...cur.pagePatterns, ...next.pagePatterns };
        if (next.notifications) cur.notifications = { ...cur.notifications, ...next.notifications };
        if (next.identification) cur.identification = { ...cur.identification, ...next.identification };
        if (typeof next.autoResearch === "boolean") cur.autoResearch = next.autoResearch;
        if (next.weights) for (const [k, v] of Object.entries(next.weights)) if (k in cur.weights && Number.isFinite(Number(v))) cur.weights[k as WeightKey] = Math.max(0, Math.min(100, Number(v)));
        audit(d, "settings", Object.keys(next).join(", "));
        return cur;
      });
    case "rotate_site_key":
      return mutateAgent((d) => {
        d.settings.siteKey = `site_${Math.random().toString(36).slice(2, 12)}`;
        audit(d, "site_key_rotated", "Old snippets stop working");
      });
    case "apply_weight": {
      const key = s(b, "key") as WeightKey;
      return mutateAgent((d) => {
        const insight = analyseOutcomes(d).insights.find((i) => i.key === key);
        if (!insight?.suggestion) throw new Error("No current suggestion for this signal");
        const from = d.settings.weights[key];
        d.settings.weights[key] = insight.suggestion.to;
        d.weightHistory.unshift({ at: new Date().toISOString(), key, from, to: insight.suggestion.to, reason: insight.suggestion.reason });
        audit(d, "weight_changed", `${key}: ${from} → ${insight.suggestion.to} (${insight.suggestion.reason})`);
      });
    }

    case "snapshot":
      return mutateAgent((d) => takeSnapshot(d));
    case "digest": {
      await mutateAgent((d) => takeSnapshot(d));
      const db = await readAgent();
      const dg = buildDigest(db, "manual");
      await deliverDigest(db, dg);
      await mutateAgent((d) => recordDigest(d, dg));
      return dg;
    }
    case "demo_add":
      return mutateAgent((d) => {
        removeDemoData(d);
        addDemoData(d);
        audit(d, "demo", "Demo data loaded");
      });
    case "demo_remove":
      return mutateAgent((d) => {
        removeDemoData(d);
        audit(d, "demo", "Demo data removed");
      });
    default:
      throw new Error(`Unknown action ${action}`);
  }
}
