import Link from "next/link";
import { Act } from "@/components/agent/Act";
import { Cat, Score, SOURCE_LABEL, Trend, fmtDateTime } from "@/components/agent/bits";
import { CompanyLogo } from "@/components/CompanyLogo";
import { readAgent } from "@/lib/agent/store";
import { ago, env, overview } from "@/lib/agent/view";

export default async function AgentOverview() {
  const db = await readAgent();
  const { rows, stats } = overview(db);
  const e = env(db);
  const top = rows.filter((r) => r.s.category === "High").slice(0, 6);
  const recent = [...db.signals].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  const name = (id: string | null) => (id ? db.companies.find((c) => c.id === id)?.name : undefined) ?? "Anonymous visitor";
  const lastDigest = db.digests[0];

  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Today&apos;s buyers</h1>
          <p>Companies showing buying intent across your website, LinkedIn, Instagram and newsletter, scored against your ICP. Scores are a prioritisation estimate, not proof of intent to buy.</p>
        </div>
        <div className="ag-head-actions">
          <Act action="digest" busy="Sending…" variant="primary">Send daily digest now</Act>
          <Act action="snapshot" busy="Saving…">Save score snapshot</Act>
        </div>
      </div>

      <div className="ag-stats">
        <div className="ag-stat"><b>{stats.total}</b><span>Identified companies</span></div>
        <div className="ag-stat hi"><b>{stats.high}</b><span>High intent</span></div>
        <div className="ag-stat"><b>{stats.medium}</b><span>Medium intent</span></div>
        <div className="ag-stat"><b>{stats.low}</b><span>Low intent</span></div>
        <div className="ag-stat"><b>{stats.newToday}</b><span>New today</span></div>
        <div className="ag-stat"><b>{stats.increasing}</b><span>Intent rising (+10)</span></div>
        <div className="ag-stat"><b>{stats.draftsPending}</b><span>Drafts awaiting approval</span></div>
      </div>

      <div className="ag-grid2">
        <div>
          <section className="ag-card">
            <h2>Worth contacting today</h2>
            {top.length === 0 && <p className="ag-empty">No high-intent companies yet. They appear here when a company crosses {db.settings.thresholds.high}.</p>}
            <div className="ag-scroll">
              <table className="ag-table">
                <tbody>
                  {top.map((r) => (
                    <tr key={r.c.id}>
                      <td>
                        <div className="ag-co">
                          <CompanyLogo src={r.c.logoUrl} name={r.c.name} domain={r.c.domain} size={34} />
                          <div>
                            <Link href={`/agent/companies/${r.c.id}`}>{r.c.name}</Link> {r.c.demo && <span className="ag-tag demo">Demo</span>}
                            <small>{r.s.explanation.slice(0, 2).join(" · ")}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Score n={r.s.score} category={r.s.category} /> <Trend d={r.trend} prev={r.prev} />
                      </td>
                      <td className="small">{r.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ag-note">
              <Link href="/agent/companies" className="ag-link">All companies →</Link>
            </p>
          </section>

          <section className="ag-card">
            <h2>Latest signals</h2>
            <ul className="ag-timeline">
              {recent.map((s) => (
                <li key={s.id}>
                  <time>{ago(s.at)}</time>
                  <span className={`ag-dot ${s.source}`} />
                  <span>
                    <b>{name(s.companyId)}</b> · {SOURCE_LABEL[s.source]} {s.type.replace(/_/g, " ")} <span className="muted">{s.title ? `· ${s.title}` : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div>
          <section className="ag-card">
            <h2>Daily digest</h2>
            <p className="small muted">Runs daily at {String(db.settings.notifications.deliveryHourUtc).padStart(2, "0")}:00 UTC via Vercel Cron, or on demand.</p>
            <ul className="ag-list" style={{ marginTop: 10 }}>
              <li><span>Slack</span><span className={`ag-tag ${e.slack && db.settings.notifications.slack ? "ok" : ""}`}>{e.slack ? (db.settings.notifications.slack ? "On" : "Off") : "Not configured"}</span></li>
              <li><span>Email (Resend)</span><span className={`ag-tag ${e.email && db.settings.notifications.email ? "ok" : ""}`}>{e.email ? (db.settings.notifications.email ? "On" : "Off") : "Not configured"}</span></li>
            </ul>
            {lastDigest && (
              <>
                <p className="small" style={{ marginTop: 12 }}>
                  Last: {fmtDateTime(lastDigest.at)} ({lastDigest.trigger}), {lastDigest.items.length} companies. Slack {lastDigest.slack.replace("_", " ")}, email {lastDigest.email.replace("_", " ")}.
                </p>
                <details style={{ marginTop: 8 }}>
                  <summary className="small">Show digest text</summary>
                  <pre className="ag-code" style={{ marginTop: 8 }}>{lastDigest.text}</pre>
                </details>
              </>
            )}
          </section>
          <section className="ag-card">
            <h2>Needs attention</h2>
            <ul className="ag-list">
              <li><Link href="/agent/outreach" className="ag-link">Drafts awaiting approval</Link><b>{stats.draftsPending}</b></li>
              <li><Link href="/agent/people" className="ag-link">Uncertain person matches</Link><b>{stats.uncertainPeople}</b></li>
              <li><Link href="/agent/signals" className="ag-link">Anonymous visitors</Link><b>{stats.anonymousVisitors}</b></li>
              <li><Link href="/agent/companies?cat=Excluded" className="ag-link">Excluded companies</Link><b>{stats.excluded}</b></li>
            </ul>
          </section>
          <section className="ag-card">
            <h2>Audit log</h2>
            <ul className="ag-list small">
              {db.audit.slice(0, 8).map((a, i) => (
                <li key={i}>
                  <span>{a.detail}</span>
                  <span className="muted" style={{ whiteSpace: "nowrap" }}>{ago(a.at)}</span>
                </li>
              ))}
              {!db.audit.length && <li className="muted">Nothing yet.</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
