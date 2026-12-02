"use client";
import { useCallback, useEffect, useState } from "react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { DashHeader } from "@/components/DashHeader";
import type { BuyerNote } from "@/lib/buyer-agent";
import type { Candidate, Excluded, Tier } from "@/lib/buyers";
import { caseStudyById } from "@/lib/content";
import type { BuyerRun } from "@/lib/types";

type State = {
  run: BuyerRun | null;
  ai: boolean;
  icp: { name: string; criteria: { label: string; value: string; points: number }[]; exclusions: string[] };
  engagementRules: { label: string; points: string }[];
  tierRules: { tier: string; rule: string }[];
  sources: {
    newsletter: { issues: number; opens: number; clicks: number; replies: number };
    linkedin: { posts: number; likes: number; comments: number; reposts: number; follows: number; visits: number };
    people: number;
    website: number;
  };
  recent: { at: string; channel: string; type: string; ref: string; person: string; title: string; company: string | null }[];
  watched: Record<string, { status: string; pageSlug?: string }>;
};

const TIERS: Tier[] = ["Hot", "Warm", "Nurture", "Poor fit"];
const TIER_CLS: Record<Tier, string> = { Hot: "t-hot", Warm: "t-warm", Nurture: "t-nurture", "Poor fit": "t-poor" };
const ACTION_LABEL: Record<string, string> = {
  newsletter_open: "opened",
  newsletter_click: "clicked",
  newsletter_reply: "replied to",
  linkedin_like: "liked",
  linkedin_comment: "commented on",
  linkedin_repost: "reposted",
  linkedin_follow: "followed",
  linkedin_profile_visit: "visited",
};

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return res.json();
}

export default function BuyerFinder() {
  const [s, setS] = useState<State>();
  const [filter, setFilter] = useState<Tier | "All">("All");
  const [open, setOpen] = useState<string>();
  const [busy, setBusy] = useState<string>();

  const load = useCallback(async () => {
    try {
      setS(await fetch("/api/buyers", { cache: "no-store" }).then((r) => r.json()));
    } catch {}
  }, []);

  const running = s?.run?.status === "running";
  const generating = s ? Object.values(s.watched).some((w) => w.status === "generating") : false;
  useEffect(() => {
    load();
    const t = setInterval(load, running || generating ? 1200 : 5000);
    return () => clearInterval(t);
  }, [load, running, generating]);

  const run = async () => {
    await post("/api/buyers/run");
    load();
  };
  const watch = async (firmId: string, generate: boolean) => {
    setBusy(firmId + generate);
    await post("/api/buyers/watch", { firmId, generate });
    setBusy(undefined);
    load();
  };

  if (!s) return <div className="dash-loading">Loading Buyer Finder…</div>;
  const r = s.run;
  const done = r?.status === "done" && r.candidates;
  const notes = new Map((r?.notes ?? []).map((n) => [n.firmId, n]));
  const list = (r?.candidates ?? []).filter((c) => filter === "All" || c.tier === filter);
  const counts = Object.fromEntries(TIERS.map((t) => [t, (r?.candidates ?? []).filter((c) => c.tier === t).length]));

  return (
    <div className="dash">
      <DashHeader
        chips={
          <span className={`chip ${s.ai ? "chip-on" : ""}`} title={s.ai ? "Notes are written by Claude and fact-checked" : "Set ANTHROPIC_API_KEY to use Claude"}>
            Analyst: {s.ai ? "Claude" : "rules-based, no API key"}
          </span>
        }
      />

      <section className="bf-hero">
        <div>
          <h1>Buyer Finder</h1>
          <p>
            Reads who is opening and clicking the newsletter and engaging with the LinkedIn page, joins it with website visits, scores every company against
            the ICP and lists the likely buyers, with who to contact and what to lead with.
          </p>
        </div>
        <div className="bf-run">
          <button className="btn" onClick={run} disabled={running}>
            {running ? "Analysing…" : r ? "Run again" : "Run analysis"}
          </button>
          {r?.finishedAt && <span className="muted small">Last run {ago(r.finishedAt)}</span>}
        </div>
      </section>

      <div className="dash-grid">
        <section>
          {!r && (
            <div className="panel bf-empty">
              <h3>No analysis yet</h3>
              <p className="muted">
                Run the analysis to score {s.sources.people} people across {s.sources.newsletter.issues} newsletter issues and {s.sources.linkedin.posts} LinkedIn posts against the ICP.
              </p>
              <button className="btn" onClick={run}>
                Run analysis
              </button>
            </div>
          )}

          {r && (running || r.status === "failed") && (
            <div className="panel bf-steps">
              <h3>{running ? "Agent at work" : "Analysis failed"}</h3>
              <ol className="progress">
                {r.steps.map((st, i) => (
                  <li key={i} className={i === r.steps.length - 1 && running ? "active" : "done"}>
                    {st.step}
                  </li>
                ))}
                {running && r.steps.length === 0 && <li className="active">Starting…</li>}
              </ol>
              {r.error && <p className="err">{r.error}</p>}
            </div>
          )}

          {done && (
            <>
              <div className="panel bf-brief">
                <div className="bf-brief-head">
                  <span className="writer">{r.writer === "claude" ? "Claude's brief" : "Rules-based brief"}</span>
                  {r.aiError && <span className="err small">Claude unavailable ({r.aiError}); used rules.</span>}
                </div>
                <p>{r.brief}</p>
                <div className="bf-tiers">
                  <button className={filter === "All" ? "on" : ""} onClick={() => setFilter("All")}>
                    All <b>{r.candidates!.length}</b>
                  </button>
                  {TIERS.map((t) => (
                    <button key={t} className={`${filter === t ? "on" : ""} ${TIER_CLS[t]}`} onClick={() => setFilter(t)}>
                      {t} <b>{counts[t]}</b>
                    </button>
                  ))}
                  <span className="muted small">
                    {r.stats?.events} actions · {r.stats?.people} people · {r.excluded?.length} set aside
                  </span>
                </div>
              </div>

              <div className="bf-list">
                {list.map((c, i) => (
                  <BuyerCard
                    key={c.firmId}
                    rank={(r.candidates ?? []).indexOf(c) + 1}
                    c={c}
                    note={notes.get(c.firmId)}
                    open={open === c.firmId}
                    onToggle={() => setOpen(open === c.firmId ? undefined : c.firmId)}
                    watched={s.watched[c.firmId]}
                    busy={busy}
                    onWatch={watch}
                    delay={i}
                  />
                ))}
              </div>

              {!!r.excluded?.length && (
                <div className="panel bf-excluded">
                  <h3>Engaged, but set aside</h3>
                  <p className="muted small">High engagement alone doesn't make a buyer. These were filtered out by the ICP rules.</p>
                  <table>
                    <tbody>
                      {r.excluded.map((x: Excluded) => (
                        <tr key={x.name}>
                          <td>{x.name}</td>
                          <td className="muted">{x.reason}</td>
                          <td className="num">engagement {x.engagement}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="side">
          <section className="panel">
            <h3>Ideal customer profile</h3>
            <p className="bf-icp-name">{s.icp.name}</p>
            <ul className="rules">
              {s.icp.criteria.map((k) => (
                <li key={k.label} title={k.value}>
                  <span>
                    <b>{k.label}</b>
                    <em>{k.value}</em>
                  </span>
                  <strong>{k.points}</strong>
                </li>
              ))}
            </ul>
            <p className="muted small bf-excl">Set aside: {s.icp.exclusions.join(", ").toLowerCase()}.</p>
          </section>

          <section className="panel">
            <h3>Data sources (sample)</h3>
            <ul className="rules">
              <li>
                <span>Newsletter · {s.sources.newsletter.issues} issues</span>
                <strong>
                  {s.sources.newsletter.opens} opens · {s.sources.newsletter.clicks} clicks · {s.sources.newsletter.replies} replies
                </strong>
              </li>
              <li>
                <span>LinkedIn · {s.sources.linkedin.posts} posts</span>
                <strong>
                  {s.sources.linkedin.likes + s.sources.linkedin.comments + s.sources.linkedin.reposts} reactions · {s.sources.linkedin.visits} page visits
                </strong>
              </li>
              <li>
                <span>Website</span>
                <strong>{s.sources.website} tracked companies</strong>
              </li>
            </ul>
          </section>

          <section className="panel">
            <h3>Scoring</h3>
            <ul className="rules">
              {s.engagementRules.map((x) => (
                <li key={x.label}>
                  <span>{x.label}</span>
                  <strong>{x.points}</strong>
                </li>
              ))}
              <li className="total">
                <span>Buyer score</span>
                <strong>½ ICP fit + ½ engagement</strong>
              </li>
              {s.tierRules.map((x) => (
                <li key={x.tier}>
                  <span>{x.tier}</span>
                  <strong>{x.rule}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <h3>Latest activity</h3>
            <ul className="bf-feed">
              {s.recent.slice(0, 14).map((e, i) => (
                <li key={i}>
                  <span className={`bf-ch bf-ch-${e.channel}`}>{e.channel === "linkedin" ? "in" : "✉"}</span>
                  <p>
                    <b>{e.person}</b>
                    {e.company ? `, ${e.company}` : ""} {ACTION_LABEL[e.type]} <em>{e.ref}</em>
                  </p>
                  <time>{ago(e.at)}</time>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Bar({ value, cls }: { value: number; cls: string }) {
  return (
    <span className={`bf-bar ${cls}`}>
      <span style={{ width: `${Math.min(100, value)}%` }} />
    </span>
  );
}

function BuyerCard({
  rank,
  c,
  note,
  open,
  onToggle,
  watched,
  busy,
  onWatch,
  delay,
}: {
  rank: number;
  c: Candidate;
  note?: BuyerNote;
  open: boolean;
  onToggle: () => void;
  watched?: { status: string; pageSlug?: string };
  busy?: string;
  onWatch: (id: string, generate: boolean) => void;
  delay: number;
}) {
  const contact = c.engagement.people.find((x) => x.id === note?.contactId) ?? c.engagement.people[0];
  const story = note ? caseStudyById(note.leadCaseStudy) : undefined;
  const ch = c.engagement.byChannel;
  return (
    <article className={`panel bf-card ${open ? "open" : ""}`} style={{ animationDelay: `${delay * 40}ms` }}>
      <div className="bf-card-top" onClick={onToggle}>
        <span className="bf-rank">{rank}</span>
        <CompanyLogo name={c.name} domain={c.domain} size={40} />
        <div className="bf-id">
          <div className="bf-name">
            <strong>{c.name}</strong>
            <span className={`bf-tier ${TIER_CLS[c.tier]}`}>{c.tier}</span>
          </div>
          <span className="muted">
            {c.industry} · {c.employees.toLocaleString("en-US")} employees · {c.region} · {c.erp}
          </span>
        </div>
        <div className="bf-scores">
          <div>
            <span>ICP fit</span>
            <Bar value={c.fit.score} cls="fit" />
            <b>{c.fit.score}</b>
          </div>
          <div>
            <span>Engagement</span>
            <Bar value={c.engagement.score} cls="eng" />
            <b>{c.engagement.score}</b>
          </div>
        </div>
        <div className="bf-total">
          <strong>{c.buyerScore}</strong>
          <span>buyer score</span>
        </div>
      </div>

      {note && (
        <div className="bf-note">
          <p>{note.summary}</p>
          <div className="bf-next">
            <span>
              <b>Next step</b> {note.nextStep}
            </span>
          </div>
          <div className="bf-meta">
            {contact && (
              <span>
                Contact: <b>{contact.name}</b>, {contact.title}
              </span>
            )}
            {story && (
              <span>
                Lead with: <b>{story.client}</b>
              </span>
            )}
            <span className={`bf-by ${note.by}`} title={note.issues?.join("; ")}>
              {note.by === "claude" ? "Claude · fact-checked ✓" : note.issues?.length ? "Rules (Claude's note failed the fact check)" : "Rules-based note"}
            </span>
          </div>
        </div>
      )}

      <div className="bf-actions">
        <div className="bf-people">
          {c.engagement.people.map((x) => (
            <span key={x.id} className={`bf-person p-${x.persona}`} title={x.actions}>
              {x.name} · {x.title}
            </span>
          ))}
        </div>
        <div className="actions">
          {watched?.status === "ready" && watched.pageSlug ? (
            <a className="btn btn-small" href={`/for/${watched.pageSlug}`} target="_blank">
              Open page ↗
            </a>
          ) : watched?.status === "generating" ? (
            <span className="status st-generating">Generating page</span>
          ) : (
            <>
              {!watched && c.tier !== "Poor fit" && (
                <button className="btn btn-small btn-ghost" disabled={busy === c.firmId + "false"} onClick={() => onWatch(c.firmId, false)}>
                  Watch on website
                </button>
              )}
              {watched && <span className="status st-watching">Watching on website</span>}
              {c.tier !== "Poor fit" && (
                <button className="btn btn-small" disabled={busy === c.firmId + "true"} onClick={() => onWatch(c.firmId, true)}>
                  Generate page
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {open && (
        <div className="bf-detail">
          <div>
            <h4>ICP fit</h4>
            <ul className="breakdown">
              {c.fit.criteria.map((k) => (
                <li key={k.label}>
                  <span>
                    {k.points === k.max ? "✓" : k.points > 0 ? "◐" : "✕"} {k.label} <em className="muted">({k.detail})</em>
                  </span>
                  <strong>
                    {k.points}/{k.max}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Engagement by channel</h4>
            <ul className="breakdown">
              <li>
                <span>Newsletter</span>
                <strong>{ch.newsletter}</strong>
              </li>
              <li>
                <span>LinkedIn</span>
                <strong>{ch.linkedin}</strong>
              </li>
              <li>
                <span>Website</span>
                <strong>{ch.website}</strong>
              </li>
              <li className="total">
                <span>Last active</span>
                <strong>{c.engagement.lastActiveDays === 0 ? "today" : `${c.engagement.lastActiveDays}d ago`}</strong>
              </li>
            </ul>
            <h4 style={{ marginTop: 12 }}>Signals</h4>
            <ul className="bf-signals">
              {c.signals.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Who is engaging</h4>
            <ul className="bf-who">
              {c.engagement.people.map((x) => (
                <li key={x.id}>
                  <b>{x.name}</b> <span className={`bf-persona p-${x.persona}`}>{x.persona.replace("-", " ")}</span>
                  <span className="muted">{x.title}</span>
                  <p>{x.actions}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}
