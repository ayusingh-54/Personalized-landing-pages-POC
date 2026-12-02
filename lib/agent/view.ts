import { baseUrl } from "../base-url";
import { aiEnabled, MODEL } from "../ai-writer";
import { storageKind } from "../store";
import { previousScores } from "./digest";
import { icpFit, scoreAll, type Category, type CompanyScore } from "./scoring";
import type { AgentCompany, AgentDB } from "./types";

export interface CompanyRow {
  c: AgentCompany;
  s: CompanyScore;
  fit: number;
  prev?: number;
  trend: number;
  action: string;
  draftsPending: number;
  outreachStatus: string;
  sources: string[];
  isNewToday: boolean;
}

export function recommendedAction(db: AgentDB, c: AgentCompany, s: CompanyScore): string {
  if (s.category === "Excluded") return `Excluded: ${s.excludedReason}`;
  const out = db.outreach.filter((o) => o.companyId === c.id);
  if (out.some((o) => o.outcome)) return `Outcome: ${out.find((o) => o.outcome)!.outcome!.replace(/_/g, " ")}`;
  if (out.some((o) => o.status === "contacted")) return "Contacted: record the outcome";
  if (out.some((o) => o.status === "approved")) return "Approved: send it yourself, then mark contacted";
  if (out.some((o) => o.status === "draft")) return "Review outreach drafts";
  const r = db.research.some((x) => x.companyId === c.id);
  if (s.category === "High") return r ? "Draft outreach" : "Run research";
  if (s.category === "Medium") return "Watch; nurture with content";
  return "No action yet";
}

export function companyRows(db: AgentDB, now = Date.now()): CompanyRow[] {
  const scores = scoreAll(db, now);
  const prev = previousScores(db, now);
  const today = new Date(now).toISOString().slice(0, 10);
  return db.companies
    .map((c) => {
      const s = scores.get(c.id)!;
      const out = db.outreach.filter((o) => o.companyId === c.id);
      const latest = [...out].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      const sources = [...new Set(db.signals.filter((x) => x.companyId === c.id).map((x) => x.source))];
      return {
        c,
        s,
        fit: icpFit(c, db.people, db.settings).score,
        prev: prev[c.id],
        trend: prev[c.id] != null ? s.score - prev[c.id] : 0,
        action: recommendedAction(db, c, s),
        draftsPending: out.filter((o) => o.status === "draft").length,
        outreachStatus: latest ? (latest.outcome ? latest.outcome.replace(/_/g, " ") : latest.status) : "none",
        sources,
        isNewToday: c.createdAt.slice(0, 10) === today,
      };
    })
    .sort((a, b) => (a.s.category === "Excluded" ? 1 : 0) - (b.s.category === "Excluded" ? 1 : 0) || b.s.score - a.s.score);
}

export function overview(db: AgentDB) {
  const rows = companyRows(db);
  const count = (cat: Category) => rows.filter((r) => r.s.category === cat).length;
  return {
    rows,
    stats: {
      total: rows.length,
      high: count("High"),
      medium: count("Medium"),
      low: count("Low"),
      excluded: count("Excluded"),
      newToday: rows.filter((r) => r.isNewToday).length,
      increasing: rows.filter((r) => r.trend >= 10 && r.s.category !== "Excluded").length,
      draftsPending: db.outreach.filter((o) => o.status === "draft").length,
      anonymousVisitors: db.visitors.filter((v) => !v.companyId).length,
      uncertainPeople: db.people.filter((p) => !p.companyId && p.possibleCompanyId).length,
    },
  };
}

export function env(db: AgentDB) {
  return {
    ai: aiEnabled(),
    model: MODEL,
    storage: storageKind,
    slack: !!process.env.SLACK_WEBHOOK_URL,
    email: !!process.env.RESEND_API_KEY,
    webhookSecret: !!process.env.VISITOR_ID_WEBHOOK_SECRET,
    cronSecret: !!process.env.CRON_SECRET,
    hasDemo: db.companies.some((c) => c.demo),
    baseUrl: baseUrl(),
  };
}

export const ago = (iso?: string) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
