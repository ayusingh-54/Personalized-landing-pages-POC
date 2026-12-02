import { aiEnabled, aiWrite } from "./ai-writer";
import { enrichCompany } from "./enrich";
import { checkGrounding } from "./grounding";
import { sendSlack } from "./notify";
import { rulesWrite } from "./rules-writer";
import { classify, scoreEvents } from "./scoring";
import { mutate, newId, readDB } from "./store";
import type { LandingPage, PageContent } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIN_STEP_MS = 900; // keeps each step visible on the dashboard during a live demo

/** Records a page view. Returns true when this view pushed the company over the threshold. */
export async function recordVisit(companyId: string, path: string, sessionId: string): Promise<boolean> {
  return mutate((db) => {
    const company = db.companies.find((c) => c.id === companyId);
    if (!company) throw new Error(`Unknown company ${companyId}`);
    const before = scoreEvents(db.events.filter((e) => e.companyId === companyId));
    db.events.push({ id: newId("ev"), companyId, sessionId, path, at: new Date().toISOString() });
    const after = scoreEvents(db.events.filter((e) => e.companyId === companyId));
    if (company.status === "watching" && !before.highIntent && after.highIntent) {
      company.status = "generating";
      company.highIntentAt = new Date().toISOString();
      company.progress = [{ step: `High intent: score ${after.score} crossed the threshold`, at: new Date().toISOString() }];
      company.error = undefined;
      return true;
    }
    return false;
  });
}

export async function markGenerating(companyId: string, reason: string) {
  await mutate((db) => {
    const c = db.companies.find((x) => x.id === companyId);
    if (!c) throw new Error(`Unknown company ${companyId}`);
    c.status = "generating";
    c.error = undefined;
    c.progress = [{ step: reason, at: new Date().toISOString() }];
  });
}

async function step<T>(companyId: string, label: string, work: () => Promise<T>): Promise<T> {
  await mutate((db) => {
    const c = db.companies.find((x) => x.id === companyId)!;
    c.progress = [...(c.progress ?? []), { step: label, at: new Date().toISOString() }];
  });
  const [result] = await Promise.all([work(), sleep(MIN_STEP_MS)]);
  return result;
}

const running = new Set<string>();

export async function runGeneration(companyId: string) {
  if (running.has(companyId)) return;
  running.add(companyId);
  try {
    const db = await readDB();
    const company = db.companies.find((c) => c.id === companyId);
    if (!company) return;
    const events = db.events.filter((e) => e.companyId === companyId);
    const summary = scoreEvents(events);
    const pagesViewed = events.map((e) => classify(e.path).label);

    const enrichment = await step(companyId, `Enriching ${company.domain}: logo and what they do`, () => enrichCompany(company));
    await mutate((d) => {
      d.companies.find((c) => c.id === companyId)!.enrichment = enrichment;
    });

    let content: PageContent | undefined;
    let writer: LandingPage["writer"] = "rules";
    let model: string | undefined;
    let attempts = 0;
    let feedback: string[] = [];

    if (aiEnabled()) {
      for (attempts = 1; attempts <= 2 && !content; attempts++) {
        const label =
          attempts === 1
            ? "Claude is picking case studies and writing the headline and pain points"
            : "Fact check failed, asking Claude to fix it";
        try {
          const draft = await step(companyId, label, () =>
            aiWrite({ enrichment, caseStudiesRead: summary.caseStudiesRead, pagesViewed, feedback }),
          );
          const report = await step(companyId, "Checking every claim against the case study library", async () =>
            checkGrounding(draft.content, company.name),
          );
          if (report.passed) {
            content = draft.content;
            writer = "claude";
            model = draft.model;
          } else {
            feedback = report.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`);
          }
        } catch (err) {
          feedback = [];
          await step(companyId, `AI step error: ${(err as Error).message.slice(0, 140)}`, async () => undefined);
          break;
        }
      }
      attempts = Math.min(attempts - (content ? 1 : 0), 2);
    }

    if (!content) {
      const label = aiEnabled()
        ? "Falling back to the rules-based writer (library facts only)"
        : "Picking case studies and writing copy (rules-based writer, no API key set)";
      content = await step(companyId, label, async () =>
        rulesWrite({
          companyName: company.name,
          industry: enrichment.industry,
          description: enrichment.description,
          caseStudiesRead: summary.caseStudiesRead,
        }),
      );
      writer = "rules";
      model = undefined;
    }

    const grounding = await step(companyId, "Final fact check and publishing page", async () => checkGrounding(content!, company.name));
    if (!grounding.passed) throw new Error("Page failed the fact check and was not published.");

    // Keep the existing URL on regenerate so a link already sent to the prospect keeps working.
    const slug = company.pageSlug ?? `${companyId}-${Math.random().toString(36).slice(2, 6)}`;
    const url = `/for/${slug}`;
    const isAgent = company.source === "agent";
    const message = isAgent ? `Draft page for ${company.name} is ready for review.` : `${company.name} is high intent. Their page is ready.`;
    const slack = await sendSlack(message, isAgent ? `/agent/companies/${companyId.replace(/^agent-/, "")}` : url);

    await mutate((d) => {
      const c = d.companies.find((x) => x.id === companyId)!;
      d.pages = d.pages.filter((p) => p.companyId !== companyId);
      d.pages.push({ slug, companyId, createdAt: new Date().toISOString(), writer, model, attempts: Math.max(attempts, 1), content: content!, grounding, enrichment, ...(isAgent ? { published: false } : {}) });
      c.status = "ready";
      c.pageSlug = slug;
      c.progress = [...(c.progress ?? []), { step: slack === "sent" ? "Page ready, Slack notified" : "Page ready", at: new Date().toISOString() }];
      d.notifications.push({ id: newId("n"), companyId, kind: "page_ready", message, url, at: new Date().toISOString(), slack });
    });
  } catch (err) {
    const msg = (err as Error).message;
    await mutate((d) => {
      const c = d.companies.find((x) => x.id === companyId);
      if (!c) return;
      c.status = "failed";
      c.error = msg;
      d.notifications.push({ id: newId("n"), companyId, kind: "failed", message: `Page generation failed for ${c.name}: ${msg}`, at: new Date().toISOString(), slack: "not_configured" });
    });
  } finally {
    running.delete(companyId);
  }
}
