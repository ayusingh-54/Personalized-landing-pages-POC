"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { FernMark } from "@/components/FernMark";
import { BRAND, CASE_STUDIES } from "@/lib/content";
import type { DashboardState } from "@/lib/view";

type Co = DashboardState["companies"][number];
type Note = DashboardState["notifications"][number];

const STATUS: Record<string, { label: string; cls: string }> = {
  watching: { label: "Watching", cls: "st-watching" },
  generating: { label: "Generating", cls: "st-generating" },
  ready: { label: "Page ready", cls: "st-ready" },
  failed: { label: "Failed", cls: "st-failed" },
};

function ago(iso?: string) {
  if (!iso) return "–";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

const logo = (c: Co) => c.enrichment?.logoUrl ?? `https://www.google.com/s2/favicons?domain=${c.domain}&sz=128`;

function bestUnreadCaseStudy(c: Co) {
  const industry = c.enrichment?.industry ?? c.profile?.industry;
  const unread = CASE_STUDIES.filter((cs) => !c.summary.caseStudiesRead.includes(cs.id));
  return (unread.find((cs) => cs.industry === industry) ?? unread[0] ?? CASE_STUDIES[0]).id;
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return res.json();
}

export default function Dashboard() {
  const [state, setState] = useState<DashboardState>();
  const [open, setOpen] = useState<string>();
  const [toasts, setToasts] = useState<Note[]>([]);
  const [copied, setCopied] = useState<string>();
  const [domain, setDomain] = useState("");
  const [addError, setAddError] = useState<string>();
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    let s: DashboardState;
    try {
      s = await fetch("/api/state", { cache: "no-store" }).then((r) => r.json());
    } catch {
      return; // server restarting; try again on the next tick
    }
    setState(s);
    const ids = new Set(s.notifications.map((n) => n.id));
    if (seen.current) {
      const fresh = s.notifications.filter((n) => !seen.current!.has(n.id));
      if (fresh.length) setToasts((t) => [...fresh, ...t].slice(0, 3));
    }
    seen.current = ids;
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [load]);

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(undefined), 1600);
  };
  const pageUrl = (slug: string) => `${location.origin}/for/${slug}`;
  const emailDraft = (c: Co) =>
    `Subject: ${c.name} + ${BRAND.name}\n\nHi,\n\nI put together a short page on how finance teams like yours at ${c.name} are taking the manual work out of accounts payable, with two customer stories that look closest to your setup:\n\n${pageUrl(c.pageSlug!)}\n\nIf it's useful, you can grab 20 minutes with me straight from the page.\n\nBest,\n${BRAND.salesContact.name}`;

  const simulate = async (c: Co, kind: "pricing" | "case" | "home") => {
    const path = kind === "pricing" ? "/pricing" : kind === "home" ? "/" : `/case-studies/${bestUnreadCaseStudy(c)}`;
    await post("/api/simulate", { companyId: c.id, paths: [path] });
    load();
  };
  const regenerate = async (c: Co) => {
    await post("/api/generate", { companyId: c.id });
    load();
  };
  const reset = async () => {
    if (!confirm("Reset all demo data to the starting state?")) return;
    await post("/api/reset", {});
    seen.current = null;
    setToasts([]);
    setOpen(undefined);
    load();
  };
  const addCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(undefined);
    const res = await post("/api/companies", { domain });
    if (res.error) setAddError(res.error);
    else {
      setDomain("");
      setOpen(res.id);
      load();
    }
  };

  if (!state) return <div className="dash-loading">Loading dashboard…</div>;
  const { companies, notifications, config } = state;
  const high = companies.filter((c) => c.summary.highIntent).length;
  const ready = companies.filter((c) => c.status === "ready").length;

  return (
    <div className="dash">
      <header className="dash-top">
        <div className="dash-brand">
          <FernMark size={24} />
          <span>{BRAND.name}</span>
          <span className="dash-sub">High-intent visitors</span>
        </div>
        <div className="dash-chips">
          <span className={`chip ${config.ai ? "chip-on" : ""}`} title={config.ai ? "Pages are written by Claude and fact-checked" : "Set ANTHROPIC_API_KEY to use Claude"}>
            Writer: {config.ai ? `Claude (${config.model})` : "rules-based, no API key"}
          </span>
          <span className={`chip ${config.slack ? "chip-on" : ""}`}>Alerts: {config.slack ? "Slack + on-screen" : "on-screen"}</span>
          <Link href="/" className="chip chip-link" target="_blank">
            Website ↗
          </Link>
        </div>
      </header>

      <section className="stats">
        <div>
          <strong>{companies.length}</strong>
          <span>companies identified</span>
        </div>
        <div>
          <strong>{high}</strong>
          <span>high intent</span>
        </div>
        <div>
          <strong>{ready}</strong>
          <span>pages ready</span>
        </div>
        <div>
          <strong>{config.threshold}</strong>
          <span>intent threshold</span>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <table className="visitors">
            <thead>
              <tr>
                <th>Company</th>
                <th>Pages viewed</th>
                <th className="num">Visits</th>
                <th>Last seen</th>
                <th>Intent score</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => {
                const s = c.summary;
                const st = STATUS[c.status];
                const isOpen = open === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr className={`row ${isOpen ? "row-open" : ""} ${c.status === "generating" ? "row-gen" : ""}`} onClick={() => setOpen(isOpen ? undefined : c.id)}>
                      <td>
                        <div className="co">
                          <CompanyLogo src={logo(c)} name={c.name} domain={c.domain} size={34} />
                          <div>
                            <strong>{c.name}</strong>
                            <span>{c.domain}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="pv">
                          {s.counts.pricing > 0 && <span className="pv-chip pv-pricing">Pricing ×{s.counts.pricing}</span>}
                          {s.counts.caseStudy > 0 && <span className="pv-chip pv-case">Case studies ×{s.counts.caseStudy}</span>}
                          {s.counts.caseStudyIndex > 0 && <span className="pv-chip">Story list ×{s.counts.caseStudyIndex}</span>}
                          {s.counts.home > 0 && <span className="pv-chip">Home ×{s.counts.home}</span>}
                          {s.pageViews === 0 && <span className="muted">No visits yet</span>}
                        </div>
                      </td>
                      <td className="num">{s.visits}</td>
                      <td className="muted">{ago(s.lastSeen)}</td>
                      <td>
                        <div className="score">
                          <span className={`score-n ${s.highIntent ? "hot" : ""}`}>{s.score}</span>
                          <span className="bar">
                            <span className="fill" style={{ width: `${Math.min(100, s.score)}%` }} />
                            <span className="tick" style={{ left: `${config.threshold}%` }} />
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`status ${st.cls}`}>{st.label}</span>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="detail-row">
                        <td colSpan={6}>
                          <div className="detail">
                            <div className="detail-col">
                              <h4>Recent activity</h4>
                              {c.recent.length === 0 && <p className="muted">Nothing yet. Simulate a visit below.</p>}
                              <ul className="timeline">
                                {c.recent.map((r, i) => (
                                  <li key={i}>
                                    <span>{r.label}</span>
                                    <em>{ago(r.at)}</em>
                                  </li>
                                ))}
                              </ul>
                              <div className="sim">
                                <span>Simulate a visit</span>
                                <button onClick={() => simulate(c, "pricing")}>+ Pricing</button>
                                <button onClick={() => simulate(c, "case")}>+ Case study</button>
                                <button onClick={() => simulate(c, "home")}>+ Home</button>
                              </div>
                            </div>
                            <div className="detail-col">
                              <h4>Why this score</h4>
                              <ul className="breakdown">
                                {s.breakdown.map((b) => (
                                  <li key={b.label}>
                                    <span>{b.label}</span>
                                    <strong>+{b.points}</strong>
                                  </li>
                                ))}
                                <li className="total">
                                  <span>Total (threshold {config.threshold})</span>
                                  <strong>{s.score}</strong>
                                </li>
                              </ul>
                              {c.enrichment && (
                                <div className="enrich">
                                  <h4>Enrichment {c.enrichment.source === "live" ? "(live from homepage)" : "(cached profile)"}</h4>
                                  <p>{c.enrichment.description}</p>
                                  <p className="muted">Industry: {c.enrichment.industry}</p>
                                </div>
                              )}
                            </div>
                            <div className="detail-col">
                              {(c.status === "generating" || (c.status !== "ready" && c.progress?.length)) && (
                                <>
                                  <h4>{c.status === "generating" ? "Building their page" : "Last run"}</h4>
                                  <ol className="progress">
                                    {c.progress?.map((p, i) => (
                                      <li key={i} className={i === c.progress!.length - 1 && c.status === "generating" ? "active" : "done"}>
                                        {p.step}
                                      </li>
                                    ))}
                                  </ol>
                                  {c.error && <p className="err">{c.error}</p>}
                                </>
                              )}
                              {c.status === "watching" && !c.progress?.length && (
                                <>
                                  <h4>Landing page</h4>
                                  <p className="muted">
                                    Generated automatically when the score reaches {config.threshold}. {config.threshold - s.score > 0 ? `${config.threshold - s.score} points to go.` : ""}
                                  </p>
                                  <button className="link-btn" onClick={() => regenerate(c)}>
                                    Generate now anyway
                                  </button>
                                </>
                              )}
                              {c.status === "ready" && c.page && (
                                <>
                                  <h4>
                                    Landing page{" "}
                                    <span className="writer">
                                      {c.page.writer === "claude" ? `Claude · ${c.page.attempts} attempt${c.page.attempts > 1 ? "s" : ""}` : c.page.writer === "rules" ? "Rules-based writer" : "Pre-generated backup"}
                                    </span>
                                  </h4>
                                  <p className="headline-preview">“{c.page.headline}”</p>
                                  <p className="muted small">{c.page.selectionReason}</p>
                                  <ul className="checks">
                                    {c.page.grounding.checks.map((k) => (
                                      <li key={k.label} className={k.ok ? "ok" : "bad"} title={k.detail}>
                                        {k.label}
                                      </li>
                                    ))}
                                  </ul>
                                  {c.page.booking && <p className="booked-note">Call booked: {c.page.booking.slot}</p>}
                                  <div className="actions">
                                    <a className="btn btn-small" href={`/for/${c.page.slug}`} target="_blank">
                                      Open page ↗
                                    </a>
                                    <button className="btn btn-small btn-ghost" onClick={() => copy(`l-${c.id}`, pageUrl(c.page!.slug))}>
                                      {copied === `l-${c.id}` ? "Copied" : "Copy link"}
                                    </button>
                                    <button className="btn btn-small btn-ghost" onClick={() => copy(`e-${c.id}`, emailDraft(c))}>
                                      {copied === `e-${c.id}` ? "Copied" : "Copy email"}
                                    </button>
                                  </div>
                                  <button className="link-btn" onClick={() => regenerate(c)}>
                                    Regenerate
                                  </button>
                                </>
                              )}
                              {c.status === "failed" && (
                                <button className="link-btn" onClick={() => regenerate(c)}>
                                  Try again
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>

        <aside className="side">
          <section className="panel">
            <h3>Notifications</h3>
            <ul className="notes">
              {notifications.length === 0 && <li className="muted">None yet</li>}
              {notifications.map((n) => (
                <li key={n.id} className={`note note-${n.kind}`}>
                  <p>{n.message}</p>
                  <div>
                    <em>{ago(n.at)}</em>
                    {n.slack === "sent" && <em>· Slack ✓</em>}
                    {n.url && (
                      <a href={n.url} target="_blank">
                        Open page ↗
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <h3>Scoring rules</h3>
            <ul className="rules">
              {config.rules.map((r) => (
                <li key={r.label}>
                  <span>{r.label}</span>
                  <strong>{r.points}</strong>
                </li>
              ))}
              <li className="total">
                <span>High intent at</span>
                <strong>{config.threshold} points</strong>
              </li>
            </ul>
            <p className="muted small">Pricing twice plus one case study read reaches the threshold.</p>
          </section>

          <section className="panel">
            <h3>Demo controls</h3>
            <form onSubmit={addCompany} className="add">
              <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Add a company by domain, e.g. acme.com" />
              <button className="btn btn-small" disabled={!domain}>
                Add
              </button>
            </form>
            {addError && <p className="err">{addError}</p>}
            <button className="link-btn danger" onClick={reset}>
              Reset demo data
            </button>
          </section>
        </aside>
      </div>

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <div>
              <strong>{t.kind === "page_ready" ? "Page ready" : t.kind === "call_booked" ? "Call booked" : "Generation failed"}</strong>
              <p>{t.message}</p>
            </div>
            <div className="toast-actions">
              {t.url && (
                <a href={t.url} target="_blank" className="btn btn-small">
                  Open
                </a>
              )}
              {t.url && (
                <button className="btn btn-small btn-ghost" onClick={() => copy(`t-${t.id}`, location.origin + t.url)}>
                  {copied === `t-${t.id}` ? "Copied" : "Copy link"}
                </button>
              )}
              <button className="toast-x" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))} aria-label="Dismiss">
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
