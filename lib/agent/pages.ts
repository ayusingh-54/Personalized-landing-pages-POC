import { mapIndustry } from "../icp";
import { markGenerating, runGeneration } from "../pipeline";
import { mutate, readDB } from "../store";
import type { LandingPage } from "../types";
import { readAgent } from "./store";

// Bridges the agent to the existing personalised landing page generator (lib/pipeline.ts).
// Pages created for the agent are saved unpublished: the owner previews and approves them
// before the public URL works.

export const legacyIdFor = (agentCompanyId: string) => `agent-${agentCompanyId}`;

export async function pageFor(agentCompanyId: string): Promise<{ page?: LandingPage; status?: string; progress?: { step: string; at: string }[]; error?: string }> {
  const db = await readDB();
  const id = legacyIdFor(agentCompanyId);
  const c = db.companies.find((x) => x.id === id);
  return { page: db.pages.find((p) => p.companyId === id), status: c?.status, progress: c?.progress, error: c?.error };
}

/** Registers the company with the page generator and marks it generating. Run `runGeneration(id)` after. */
export async function startPage(agentCompanyId: string): Promise<string> {
  const adb = await readAgent();
  const c = adb.companies.find((x) => x.id === agentCompanyId);
  if (!c) throw new Error("Unknown company");
  const r = adb.research.find((x) => x.companyId === agentCompanyId);
  const id = legacyIdFor(agentCompanyId);
  await mutate((db) => {
    const profile = { description: r?.company_summary ?? c.description ?? `${c.name} (${c.domain})`, industry: mapIndustry(r?.industry ?? c.industry ?? "") };
    const existing = db.companies.find((x) => x.id === id);
    if (existing) Object.assign(existing, { name: c.name, domain: c.domain, profile });
    else db.companies.push({ id, name: c.name, domain: c.domain, profile, status: "watching", source: "agent" });
  });
  await markGenerating(id, "Requested from the Buyer Intent Agent");
  return id;
}

export { runGeneration };

export async function setPublished(agentCompanyId: string, published: boolean) {
  await mutate((db) => {
    const p = db.pages.find((x) => x.companyId === legacyIdFor(agentCompanyId));
    if (!p) throw new Error("No page yet");
    p.published = published;
  });
}
