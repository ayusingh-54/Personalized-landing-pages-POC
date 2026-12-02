import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/components/agent/Act";
import { Cat, SOURCE_LABEL, Score, Trend, fmtDateTime } from "@/components/agent/bits";
import { CopyButton, DraftEditor } from "@/components/agent/Forms";
import { CompanyLogo } from "@/components/CompanyLogo";
import { previousScores } from "@/lib/agent/digest";
import { pageFor } from "@/lib/agent/pages";
import { icpFit, scoreCompany, WEBSITE_TYPES } from "@/lib/agent/scoring";
import { readAgent } from "@/lib/agent/store";
import { ago, env, recommendedAction } from "@/lib/agent/view";
import { caseStudyById } from "@/lib/content";

export default async function CompanyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await readAgent();
  const c = db.companies.find((x) => x.id === id);
  if (!c) notFound();
  const e = env(db);
  const s = scoreCompany(c, db.signals, db.people, db.settings);
  const fit = icpFit(c, db.people, db.settings);
  const prev = previousScores(db)[c.id];
  const r = db.research.find((x) => x.companyId === id);
  const people = db.people.filter((p) => p.companyId === id);
  const possible = db.people.filter((p) => !p.companyId && p.possibleCompanyId === id);
  const signals = db.signals.filter((x) => x.companyId === id).sort((a, b) => b.at.localeCompare(a.at));
  const web = signals.filter((x) => WEBSITE_TYPES.includes(x.type));
  const social = signals.filter((x) => !WEBSITE_TYPES.includes(x.type));
  const drafts = db.outreach.filter((o) => o.companyId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const personName = (pid?: string | null) => (pid ? db.people.find((p) => p.id === pid)?.name : undefined);
  const { page, status: pageStatus, progress, error: pageError } = await pageFor(id);
  const cs = r ? caseStudyById(r.recommended_case_study) : undefined;
  const excluded = s.category === "Excluded";
  const countBy = (list: typeof signals) => Object.entries(list.reduce<Record<string, number>>((m, x) => ({ ...m, [x.type]: (m[x.type] ?? 0) + 1 }), {}));

  return (
    <>
      <p className="small" style={{ marginBottom: 10 }}>
        <Link href="/agent/companies" className="ag-link">← Companies</Link>
      </p>
      <div className="ag-head">
        <div className="ag-co" style={{ gap: 14 }}>
          <CompanyLogo src={c.logoUrl} name={c.name} domain={c.domain} size={52} />
          <div>
            <h1>
              {c.name} {c.demo && <span className="ag-tag demo">Demo</span>}
            </h1>
            <p className="small">
              {c.domain} · identified by {c.idSource} ({Math.round(c.idConfidence * 100)}% confidence) · first seen {fmtDateTime(c.createdAt)}
            </p>
          </div>
        </div>
        <div className="ag-head-actions">
          {!excluded && (
            <Act action="run_all" payload={{ companyId: id }} busy="Researching, drafting… (up to a minute)" variant="primary">
              Run research, page and drafts
            </Act>
          )}
        </div>
      </div>

      <div className="ag-grid2">
        <div>
          <section className="ag-card">
            <h2>Intent score</h2>
            <div className="ag-row" style={{ marginBottom: 10 }}>
              <Score n={s.score} category={s.category} /> <Trend d={prev != null ? s.score - prev : 0} prev={prev} /> <Cat c={s.category} />
              <span className="small muted">Recommended: {recommendedAction(db, c, s)}</span>
            </div>
            {excluded && <p className="small" style={{ marginBottom: 8 }}>Excluded from outreach: {s.excludedReason}.</p>}
            <ul className="ag-bullets">
              {s.explanation.map((l) => <li key={l}>{l}</li>)}
              {!s.explanation.length && <li>No signals yet.</li>}
            </ul>
            <p className="ag-note">Points decay with a {db.settings.halfLifeDays}-day half-life. A high score is a prioritisation estimate, not proof of purchase intent.</p>
          </section>

          <section className="ag-card">
            <div className="ag-draft-head" style={{ marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>AI research</h2>
              {!excluded && (
                <Act action="research" payload={{ companyId: id }} busy="Researching…">
                  {r ? "Regenerate research" : "Generate research"}
                </Act>
              )}
            </div>
            {!r && <p className="ag-empty">No research yet. It runs automatically when the company reaches high intent, or on demand.</p>}
            {r && (
              <div className="ag-form">
                <p className="small muted">
                  {r.by === "claude" ? `Written by Claude (${r.model}), passed validation` : "Rules-based research"} · {ago(r.researchedAt)} {r.issues?.length ? `· fallback because: ${r.issues[0]}` : ""}
                </p>
                <p>{r.company_summary}</p>
                <div>
                  <h3>Why now</h3>
                  <p className="ag-why">{r.why_now}</p>
                </div>
                <div className="ag-cols">
                  <div>
                    <h3>Likely pain points</h3>
                    <ul className="ag-bullets">{r.likely_pain_points.map((x) => <li key={x}>{x}</li>)}</ul>
                  </div>
                  <div>
                    <h3>Opportunities</h3>
                    <ul className="ag-bullets">{r.business_opportunities.map((x) => <li key={x}>{x}</li>)}</ul>
                  </div>
                </div>
                <dl className="ag-kv">
                  <dt>Recommended contact</dt>
                  <dd>
                    {r.recommended_person ? (
                      <>
                        <b>{r.recommended_person.name}</b>, {r.recommended_person.designation} <span className="ag-tag">{r.recommended_person.confidence} confidence</span> <span className="muted small">({r.recommended_person.basis})</span>
                        {r.recommended_person.profile_url && (
                          <>
                            {" "}
                            <a className="ag-link" href={r.recommended_person.profile_url} target="_blank" rel="noreferrer">profile ↗</a>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="muted">No contact identified</span>
                    )}
                  </dd>
                  <dt>Lead with</dt>
                  <dd>{cs ? `${cs.client} (${cs.industry}): ${cs.results[0].value} ${cs.results[0].label}` : r.recommended_case_study}</dd>
                  <dt>Industry</dt>
                  <dd>{r.industry}</dd>
                  <dt>Priority</dt>
                  <dd>{r.priority}</dd>
                  <dt>Sources</dt>
                  <dd>
                    {r.research_sources.map((src) =>
                      src.url ? (
                        <div key={src.id}>
                          <a className="ag-link" href={src.url} target="_blank" rel="noreferrer">{src.id}: {src.label}</a>
                        </div>
                      ) : (
                        <div key={src.id} className="small">{src.id}: {src.label}</div>
                      ),
                    )}
                  </dd>
                </dl>
              </div>
            )}
          </section>

          <section className="ag-card">
            <div className="ag-draft-head" style={{ marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>Outreach drafts</h2>
              {!excluded && (
                <Act action="outreach" payload={{ companyId: id }} busy="Drafting…">
                  {drafts.some((d) => d.status === "draft") ? "Regenerate drafts" : "Draft outreach"}
                </Act>
              )}
            </div>
            {!drafts.length && <p className="ag-empty">No drafts yet. Run research first for better drafts.</p>}
            {drafts.map((o) => (
              <DraftEditor key={o.id} o={o} contact={personName(o.personId) ?? r?.recommended_person?.name} />
            ))}
          </section>

          <section className="ag-card">
            <div className="ag-draft-head" style={{ marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>Personalised landing page</h2>
              {!excluded && (
                <Act action="page" payload={{ companyId: id }} busy="Generating page…">
                  {page ? "Regenerate page" : "Generate draft page"}
                </Act>
              )}
            </div>
            {pageStatus === "generating" && <p className="small">Generating: {progress?.at(-1)?.step}</p>}
            {pageError && pageStatus === "failed" && <p className="ag-err">{pageError}</p>}
            {!page && pageStatus !== "generating" && <p className="ag-empty">No page yet. Pages are saved as drafts and stay offline until you publish them.</p>}
            {page && (
              <div className="ag-form">
                <p>
                  <b>{page.content.headline}</b>
                </p>
                <p className="small muted">
                  {page.writer === "claude" ? `Written by Claude` : "Rules writer"} · fact check {page.grounding.checks.filter((x) => x.ok).length}/{page.grounding.checks.length} passed · {page.published === false ? <span className="ag-tag draft">Draft (offline)</span> : <span className="ag-tag ok">Published</span>}
                </p>
                <div className="ag-row">
                  <a className="btn btn-small btn-ghost" href={`/for/${page.slug}?preview=1`} target="_blank" rel="noreferrer">Preview ↗</a>
                  {page.published === false ? (
                    <Act action="publish_page" payload={{ companyId: id, published: true }} variant="primary" confirm="Publish this page? The public link will work for anyone who has it, and it shows the company's name and logo.">
                      Approve and publish
                    </Act>
                  ) : (
                    <>
                      <CopyButton text={`${e.baseUrl}/for/${page.slug}`} label="Copy public link" />
                      <Act action="publish_page" payload={{ companyId: id, published: false }}>Unpublish</Act>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>

        <div>
          <section className="ag-card">
            <h2>Company</h2>
            <dl className="ag-kv">
              <dt>Industry</dt>
              <dd>{c.industry ?? <span className="muted">Unknown</span>}</dd>
              <dt>Size</dt>
              <dd>{c.employees ? `${c.employees.toLocaleString("en-US")} employees` : <span className="muted">Unknown</span>}</dd>
              <dt>Location</dt>
              <dd>{c.location ?? <span className="muted">Unknown</span>}</dd>
            </dl>
            {c.description && <p className="small" style={{ marginTop: 10 }}>{c.description}</p>}
          </section>

          <section className="ag-card">
            <h2>ICP fit: {fit.score}/100</h2>
            <ul className="ag-list small">
              {fit.lines.map((l) => (
                <li key={l.label}>
                  <span>
                    {l.label}: <span className="muted">{l.detail}</span>
                  </span>
                  <b>{l.points}/{l.max}</b>
                </li>
              ))}
            </ul>
          </section>

          <section className="ag-card">
            <h2>People ({people.length})</h2>
            <ul className="ag-list small">
              {people.map((p) => (
                <li key={p.id}>
                  <span>
                    <b>{p.name}</b>, {p.title || "title unknown"}
                    <br />
                    <span className="muted">{p.source} · {Math.round(p.confidence * 100)}%</span>
                  </span>
                  {p.profileUrl && !p.demo ? <a className="ag-link" href={p.profileUrl} target="_blank" rel="noreferrer">profile</a> : null}
                </li>
              ))}
              {!people.length && <li className="muted">No people linked. Website visits are company-level.</li>}
            </ul>
            {possible.length > 0 && (
              <>
                <h3 style={{ marginTop: 14 }}>Possible matches (name only)</h3>
                <ul className="ag-list small">
                  {possible.map((p) => (
                    <li key={p.id}>
                      <span>
                        {p.name}, {p.title} <span className="muted">(said &quot;{p.companyName}&quot;)</span>
                      </span>
                      <span className="ag-row">
                        <Act action="confirm_person" payload={{ personId: p.id, companyId: id }} variant="link">Confirm</Act>
                        <Act action="reject_person" payload={{ personId: p.id }} variant="link">Reject</Act>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="ag-card">
            <h2>Signals</h2>
            <h3>Website ({web.length})</h3>
            <ul className="ag-list small">{countBy(web).map(([k, n]) => <li key={k}><span>{k.replace(/_/g, " ")}</span><b>{n}</b></li>)}</ul>
            <h3 style={{ marginTop: 12 }}>Social and newsletter ({social.length})</h3>
            <ul className="ag-list small">{countBy(social).map(([k, n]) => <li key={k}><span>{k.replace(/_/g, " ")}</span><b>{n}</b></li>)}</ul>
          </section>

          <section className="ag-card">
            <h2>Activity timeline</h2>
            <ul className="ag-timeline">
              {signals.slice(0, 80).map((x) => (
                <li key={x.id}>
                  <time>{fmtDateTime(x.at)}</time>
                  <span className={`ag-dot ${x.source}`} />
                  <span>
                    {SOURCE_LABEL[x.source]}: {x.type.replace(/_/g, " ")}
                    {personName(x.personId) ? ` by ${personName(x.personId)}` : ""}
                    {x.title ? <span className="muted"> · {x.title}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="ag-card">
            <h2>Data</h2>
            <p className="small muted" style={{ marginBottom: 10 }}>Deletes this company, its people, signals, research and drafts (data deletion request).</p>
            <Act action="delete_company" payload={{ companyId: id }} variant="danger" then="/agent/companies" confirm={`Delete ${c.name} and all its data? This cannot be undone.`}>
              Delete company data
            </Act>
          </section>
        </div>
      </div>
    </>
  );
}
