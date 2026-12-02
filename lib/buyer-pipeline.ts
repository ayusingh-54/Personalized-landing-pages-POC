import { aiEnabled } from "./ai-writer";
import { writeBuyerNotes } from "./buyer-agent";
import { analyseBuyers } from "./buyers";
import { NEWSLETTER_ISSUES, LINKEDIN_POSTS, PEOPLE, firmById } from "./engagement-data";
import { mapIndustry } from "./icp";
import { markGenerating, runGeneration } from "./pipeline";
import { mutate, newId, readDB } from "./store";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIN_STEP_MS = 700; // keeps each step visible during a live demo

export async function startBuyerRun(): Promise<string | null> {
  return mutate((db) => {
    if (db.buyerRun?.status === "running" && Date.now() - new Date(db.buyerRun.startedAt).getTime() < 5 * 60_000) return null;
    const id = newId("run");
    db.buyerRun = { id, status: "running", startedAt: new Date().toISOString(), steps: [] };
    return id;
  });
}

async function step(runId: string, label: string) {
  await mutate((db) => {
    if (db.buyerRun?.id === runId) db.buyerRun.steps.push({ step: label, at: new Date().toISOString() });
  });
}

export async function runBuyerAnalysis(runId: string) {
  try {
    const db = await readDB();
    const t = Date.now();
    const result = analyseBuyers(db);
    await step(runId, `Loaded ${result.eventCount} newsletter and LinkedIn actions from ${PEOPLE.length} people (${NEWSLETTER_ISSUES.length} issues, ${LINKEDIN_POSTS.length} posts)`);
    await sleep(MIN_STEP_MS);
    await step(runId, "Matched people to companies and joined website visits");
    await sleep(MIN_STEP_MS);
    await step(runId, `Scored ${result.candidates.length} companies against the ICP; set aside ${result.excluded.length} (competitors, partners, customers, individuals)`);
    await sleep(MIN_STEP_MS);
    await step(
      runId,
      aiEnabled()
        ? `Claude is reviewing the top ${Math.min(10, result.candidates.filter((c) => c.tier !== "Poor fit").length)} buyers: why now, who to contact, which story to lead with`
        : "Writing notes with the rules-based analyst (no API key set)",
    );
    const written = await writeBuyerNotes(result.candidates, result.excluded);
    await step(runId, "Fact-checked every note against the engagement data");
    if (Date.now() - t < 2000) await sleep(MIN_STEP_MS);
    const hot = result.candidates.filter((c) => c.tier === "Hot").length;
    const warm = result.candidates.filter((c) => c.tier === "Warm").length;
    await mutate((d) => {
      if (d.buyerRun?.id !== runId) return;
      Object.assign(d.buyerRun, {
        status: "done",
        finishedAt: new Date().toISOString(),
        writer: written.by,
        model: written.model,
        aiError: written.error,
        brief: written.brief,
        stats: { events: result.eventCount, people: PEOPLE.length, companies: result.candidates.length },
        candidates: result.candidates,
        notes: written.notes,
        excluded: result.excluded,
      });
      d.buyerRun.steps.push({ step: `Done: ${hot} hot and ${warm} warm buyers`, at: new Date().toISOString() });
    });
  } catch (err) {
    await mutate((d) => {
      if (d.buyerRun?.id !== runId) return;
      d.buyerRun.status = "failed";
      d.buyerRun.error = (err as Error).message;
    });
  }
}

/** Puts a buyer on the website visitor watchlist, optionally generating their page now. */
export async function watchBuyer(firmId: string, generate: boolean): Promise<{ companyId: string } | { error: string }> {
  const firm = firmById(firmId);
  if (!firm) return { error: "Unknown company" };
  const res = await mutate((db) => {
    let c = db.companies.find((x) => x.id === firm.id || x.domain === firm.domain);
    if (!c) {
      c = {
        id: firm.id,
        name: firm.name,
        domain: firm.domain,
        status: "watching",
        source: "buyer-finder",
        profile: { description: firm.description, industry: mapIndustry(firm.industry) },
      };
      db.companies.push(c);
    }
    return { companyId: c.id, status: c.status };
  });
  if (generate && res.status !== "generating") await markGenerating(res.companyId, "Generation started from Buyer Finder");
  return { companyId: res.companyId };
}

export { runGeneration };
