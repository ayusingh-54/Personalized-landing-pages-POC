import { aiEnabled, MODEL } from "./ai-writer";
import { RULE_TEXT, RULES, classify, scoreEvents } from "./scoring";
import { readDB } from "./store";

export async function dashboardState() {
  const db = await readDB();
  const companies = db.companies.filter((c) => c.source !== "agent").map((c) => {
    const events = db.events.filter((e) => e.companyId === c.id).sort((a, b) => b.at.localeCompare(a.at));
    const summary = scoreEvents(events);
    const page = db.pages.find((p) => p.slug === c.pageSlug);
    return {
      ...c,
      summary,
      recent: events.slice(0, 12).map((e) => ({ at: e.at, label: classify(e.path).label, sessionId: e.sessionId })),
      page: page
        ? { slug: page.slug, createdAt: page.createdAt, writer: page.writer, model: page.model, attempts: page.attempts, grounding: page.grounding, headline: page.content.headline, selectionReason: page.content.selectionReason, caseStudies: page.content.caseStudies.map((s) => s.id), booking: page.booking }
        : undefined,
    };
  });
  companies.sort((a, b) => b.summary.score - a.summary.score);
  return {
    companies,
    notifications: [...db.notifications].filter((n) => !n.companyId.startsWith("agent-")).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20),
    config: { ai: aiEnabled(), model: MODEL, slack: !!process.env.SLACK_WEBHOOK_URL, threshold: RULES.threshold, rules: RULE_TEXT },
  };
}
export type DashboardState = Awaited<ReturnType<typeof dashboardState>>;
