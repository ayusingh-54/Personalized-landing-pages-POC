import { baseUrl as base } from "../base-url";
import { newAgentId } from "./resolve";
import { icpFit, scoreAll } from "./scoring";
import { audit } from "./store";
import type { AgentDB, Digest } from "./types";

// Daily digest + score snapshot. Runs from Vercel Cron (free plan: once a day) or by hand.
// The digest carries only what the owner needs: company, contact name and title, why now,
// score, draft status and links. No email addresses or raw visit logs.


export function takeSnapshot(db: AgentDB, now = Date.now()) {
  const date = new Date(now).toISOString().slice(0, 10);
  const scores = scoreAll(db, now);
  db.snapshots = db.snapshots.filter((s) => s.date !== date);
  db.snapshots.push({ date, scores: Object.fromEntries([...scores].map(([id, s]) => [id, s.score])) });
  db.snapshots.sort((a, b) => a.date.localeCompare(b.date));
  if (db.snapshots.length > 60) db.snapshots.splice(0, db.snapshots.length - 60);
}

/** Score from the most recent snapshot before today, for trend arrows. */
export function previousScores(db: AgentDB, now = Date.now()): Record<string, number> {
  const today = new Date(now).toISOString().slice(0, 10);
  return [...db.snapshots].reverse().find((s) => s.date < today)?.scores ?? {};
}

export function buildDigest(db: AgentDB, trigger: Digest["trigger"]): Digest {
  const scores = scoreAll(db);
  const prev = previousScores(db);
  const top = db.companies
    .map((c) => ({ c, s: scores.get(c.id)!, fit: icpFit(c, db.people, db.settings) }))
    .filter((x) => x.s.category === "High" || (x.s.category === "Medium" && x.s.score - (prev[x.c.id] ?? 0) >= 15))
    .sort((a, b) => b.s.score - a.s.score)
    .slice(0, 8);

  const lines = top.map(({ c, s, fit }) => {
    const r = db.research.find((x) => x.companyId === c.id);
    const drafts = db.outreach.filter((o) => o.companyId === c.id && o.status === "draft").length;
    const contact = r?.recommended_person ? `${r.recommended_person.name}, ${r.recommended_person.designation}` : "contact not identified yet";
    const trend = prev[c.id] != null ? ` (${s.score - prev[c.id] >= 0 ? "+" : ""}${s.score - prev[c.id]} since last snapshot)` : "";
    return [
      `*${c.name}*: intent ${s.score}${trend}, ICP fit ${fit.score}`,
      `  Activity: ${s.explanation.slice(0, 3).join("; ")}`,
      `  Why now: ${r?.why_now ?? "research not run yet"}`,
      `  Contact: ${contact}. ${drafts ? `${drafts} draft(s) awaiting approval.` : "No drafts pending."}`,
      `  ${base()}/agent/companies/${c.id}`,
    ].join("\n");
  });
  const pending = db.outreach.filter((o) => o.status === "draft").length;
  const text = top.length
    ? `Buyer Intent Agent: ${top.length} compan${top.length === 1 ? "y" : "ies"} worth contacting today. ${pending} draft(s) await approval.\n\n${lines.join("\n\n")}`
    : `Buyer Intent Agent: no high-intent companies today. ${pending} draft(s) await approval.`;
  return { id: newAgentId("dg"), at: new Date().toISOString(), trigger, items: top.map(({ c, s }) => ({ companyId: c.id, name: c.name, score: s.score })), text, slack: "not_configured", email: "not_configured" };
}

export async function deliverDigest(db: AgentDB, d: Digest) {
  const hook = process.env.SLACK_WEBHOOK_URL;
  if (db.settings.notifications.slack && hook) {
    try {
      const res = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: d.text }), signal: AbortSignal.timeout(6000) });
      d.slack = res.ok ? "sent" : "failed";
    } catch {
      d.slack = "failed";
    }
  }
  // Email via Resend (free tier) when RESEND_API_KEY and a recipient are configured.
  const key = process.env.RESEND_API_KEY;
  const to = db.settings.notifications.emailTo.trim();
  if (db.settings.notifications.email && key && to) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ from: process.env.DIGEST_FROM ?? "Buyer Intent Agent <onboarding@resend.dev>", to: [to], subject: d.text.split("\n")[0].slice(0, 120), text: d.text.replace(/\*/g, "") }),
        signal: AbortSignal.timeout(8000),
      });
      d.email = res.ok ? "sent" : "failed";
    } catch {
      d.email = "failed";
    }
  }
}

export function recordDigest(db: AgentDB, d: Digest) {
  db.digests.unshift(d);
  if (db.digests.length > 30) db.digests.length = 30;
  audit(db, "digest", `${d.trigger} digest: ${d.items.length} companies, Slack ${d.slack}, email ${d.email}`);
}
