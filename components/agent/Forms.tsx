"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Outreach, Settings, WeightKey } from "@/lib/agent/types";
import { postAction } from "./Act";

function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const run = async (action: string, payload: Record<string, unknown>, done?: (r: unknown) => string | void) => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await postAction(action, payload);
      const m = done?.(r);
      if (m) setMsg(m);
      router.refresh();
      return r;
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, msg, run };
}

export function AddCompany() {
  const [domain, setDomain] = useState("");
  const { busy, err, run } = useRun();
  return (
    <form
      className="ag-row"
      onSubmit={async (e) => {
        e.preventDefault();
        await run("add_company", { domain }, () => setDomain(""));
      }}
    >
      <input className="ag-input" placeholder="Add company by domain, e.g. acme.com" value={domain} onChange={(e) => setDomain(e.target.value)} />
      <button className="btn btn-small" disabled={busy || !domain.trim()}>{busy ? "Adding…" : "Add"}</button>
      {err && <span className="ag-err">{err}</span>}
    </form>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn btn-small btn-ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

const OUTCOME_LABEL: Record<string, string> = { replied: "Replied", meeting_booked: "Meeting booked", not_interested: "Not interested", no_response: "No response", converted: "Converted" };

export function DraftEditor({ o, contact }: { o: Outreach; contact?: string }) {
  const [subject, setSubject] = useState(o.subject ?? "");
  const [body, setBody] = useState(o.body);
  const [outcome, setOutcome] = useState("");
  const { busy, err, run } = useRun();
  const dirty = body !== o.body || subject !== (o.subject ?? "");
  const failing = o.checks.filter((c) => !c.ok);
  const fullText = o.kind === "email" ? `Subject: ${o.subject}\n\n${o.body}` : o.body;
  return (
    <div className="ag-draft">
      <div className="ag-draft-head">
        <span>
          <b>{o.kind === "email" ? "Email" : "LinkedIn message"}</b>
          {contact ? <span className="muted"> to {contact}</span> : null} <span className={`ag-tag ${o.status}`}>{o.status}</span> {o.outcome && <span className="ag-tag ok">{OUTCOME_LABEL[o.outcome]}</span>}{" "}
          <span className="ag-tag">{o.by === "claude" ? "Written by Claude" : "Rules template"}</span>
        </span>
        <span className="muted small">Drafts are never sent automatically.</span>
      </div>
      {o.status === "draft" ? (
        <>
          {o.kind === "email" && <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" />}
          <textarea value={body} onChange={(e) => setBody(e.target.value)} style={o.kind === "linkedin" ? { minHeight: 90 } : undefined} aria-label="Message" />
        </>
      ) : (
        <pre>{fullText}</pre>
      )}
      <div className="ag-checks">
        {o.checks.map((c) => (
          <span key={c.label} className={c.ok ? "" : "bad"}>
            {c.ok ? "✓" : "✗"} {c.label}: {c.detail}
          </span>
        ))}
      </div>
      <div className="ag-row">
        {o.status === "draft" && (
          <>
            {dirty && <button className="btn btn-small btn-ghost" disabled={busy} onClick={() => run("outreach_update", { id: o.id, body, subject })}>Save edits and re-check</button>}
            <button className="btn btn-small" disabled={busy || dirty || failing.length > 0} title={failing.length ? "Fix the failing checks first" : ""} onClick={() => run("outreach_update", { id: o.id, status: "approved" })}>Approve</button>
            <button className="btn btn-small ag-danger" disabled={busy} onClick={() => run("outreach_update", { id: o.id, status: "rejected" })}>Reject</button>
          </>
        )}
        {o.status === "approved" && (
          <>
            <CopyButton text={fullText} label="Copy to send" />
            <button className="btn btn-small" disabled={busy} onClick={() => run("outreach_update", { id: o.id, status: "contacted" })}>I sent it: mark contacted</button>
            <button className="btn btn-small btn-ghost" disabled={busy} onClick={() => run("outreach_update", { id: o.id, status: "draft" })}>Back to draft</button>
          </>
        )}
        {o.status === "rejected" && <button className="btn btn-small btn-ghost" disabled={busy} onClick={() => run("outreach_update", { id: o.id, status: "draft" })}>Reopen</button>}
        {o.status === "contacted" && (
          <>
            <select className="ag-input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="">{o.outcome ? `Outcome: ${OUTCOME_LABEL[o.outcome]}` : "Record outcome…"}</option>
              {Object.entries(OUTCOME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="btn btn-small" disabled={busy || !outcome} onClick={() => run("outreach_update", { id: o.id, outcome })}>Save outcome</button>
          </>
        )}
        {err && <span className="ag-err">{err}</span>}
      </div>
    </div>
  );
}

export function CsvImport({ sample }: { sample: string }) {
  const [text, setText] = useState("");
  const [platform, setPlatform] = useState("linkedin");
  const { busy, err, msg, run } = useRun();
  return (
    <div className="ag-form">
      <label>
        Platform default <small>(used when a row has no platform column)</small>
        <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="linkedin">LinkedIn</option>
          <option value="instagram">Instagram</option>
          <option value="newsletter">Newsletter</option>
        </select>
      </label>
      <label>
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setText(await f.text());
          }}
        />
      </label>
      <label>
        Or paste CSV
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={sample.split("\n").slice(0, 2).join("\n")} style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }} />
      </label>
      <div className="ag-row">
        <button
          className="btn btn-small"
          disabled={busy || !text.trim()}
          onClick={() =>
            run("import_csv", { text, platform }, (r) => {
              const x = r as { imported: number; duplicates: number; matched: number; uncertain: number; unmatched: number; newCompanies: string[]; errors: string[]; crossedHigh: string[] };
              return `Imported ${x.imported} (duplicates skipped: ${x.duplicates}). Matched to a company: ${x.matched}, uncertain: ${x.uncertain}, no company: ${x.unmatched}. New companies: ${x.newCompanies.join(", ") || "none"}.${x.crossedHigh.length ? ` ${x.crossedHigh.length} reached high intent: research started.` : ""}${x.errors.length ? ` Errors: ${x.errors.slice(0, 3).join("; ")}` : ""}`;
            })
          }
        >
          {busy ? "Importing…" : "Import"}
        </button>
        <button className="btn btn-small btn-ghost" onClick={() => setText(sample)}>Load sample CSV</button>
      </div>
      {msg && <p className="small">{msg}</p>}
      {err && <span className="ag-err">{err}</span>}
    </div>
  );
}

export function TestIdentify() {
  const [domain, setDomain] = useState("");
  const [path, setPath] = useState("/pricing");
  const { busy, err, msg, run } = useRun();
  return (
    <div className="ag-form">
      <div className="row2">
        <label>
          Company domain
          <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="acme.com" />
        </label>
        <label>
          Page visited
          <select value={path} onChange={(e) => setPath(e.target.value)}>
            {["/pricing", "/contact", "/case-studies", "/product", "/"].map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </div>
      <div className="ag-row">
        <button className="btn btn-small" disabled={busy || !domain.trim()} onClick={() => run("test_identify", { domain, path }, (r) => {
          const x = r as { match: string; crossedHigh: boolean };
          return `Recorded as ${x.match}.${x.crossedHigh ? " High intent reached: research, a draft page and outreach drafts are being prepared." : ""}`;
        })}>
          {busy ? "Sending…" : "Send test identification"}
        </button>
      </div>
      {msg && <p className="small">{msg}</p>}
      {err && <span className="ag-err">{err}</span>}
    </div>
  );
}

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function SettingsForm({ settings, labels }: { settings: Settings; labels: Record<WeightKey, string> }) {
  const [s, setS] = useState(settings);
  const [excluded, setExcluded] = useState(settings.icp.excluded.map((x) => `${x.domain}: ${x.reason}`).join("\n"));
  const { busy, err, msg, run } = useRun();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  return (
    <form
      className="ag-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const icp = { ...s.icp, excluded: excluded.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ domain: l.split(":")[0].trim().toLowerCase(), reason: l.split(":").slice(1).join(":").trim() || "Excluded" })) };
        await run("settings", { settings: { ...s, icp } }, () => "Saved. Scores now use these settings.");
      }}
    >
      <section className="ag-card">
        <h2>Your business</h2>
        <div className="ag-form">
          <div className="row2">
            <label>Company name<input value={s.business.name} onChange={(e) => set("business", { ...s.business, name: e.target.value })} /></label>
            <label>Website<input value={s.business.website} onChange={(e) => set("business", { ...s.business, website: e.target.value })} /></label>
          </div>
          <label>Product or service<input value={s.business.product} onChange={(e) => set("business", { ...s.business, product: e.target.value })} /></label>
          <label>Value proposition<textarea value={s.business.valueProp} onChange={(e) => set("business", { ...s.business, valueProp: e.target.value })} /></label>
          <p className="ag-note">Case studies come from the library in lib/content.ts (the only source of facts for pages and outreach).</p>
        </div>
      </section>

      <section className="ag-card">
        <h2>Ideal customer profile</h2>
        <div className="ag-form">
          <label>Target industries <small>comma separated, matched as text against the company industry</small><input value={s.icp.industries.join(", ")} onChange={(e) => set("icp", { ...s.icp, industries: list(e.target.value) })} /></label>
          <div className="row2">
            <label>Company size from<input type="number" value={s.icp.sizeMin} onChange={(e) => set("icp", { ...s.icp, sizeMin: Number(e.target.value) })} /></label>
            <label>to (employees)<input type="number" value={s.icp.sizeMax} onChange={(e) => set("icp", { ...s.icp, sizeMax: Number(e.target.value) })} /></label>
          </div>
          <label>Target job titles <small>comma separated</small><input value={s.icp.roles.join(", ")} onChange={(e) => set("icp", { ...s.icp, roles: list(e.target.value) })} /></label>
          <label>Target locations <small>comma separated</small><input value={s.icp.locations.join(", ")} onChange={(e) => set("icp", { ...s.icp, locations: list(e.target.value) })} /></label>
          <label>Excluded industries<input value={s.icp.excludedIndustries.join(", ")} onChange={(e) => set("icp", { ...s.icp, excludedIndustries: list(e.target.value) })} /></label>
          <label>Excluded companies <small>one per line: domain: reason (competitors, customers, partners)</small><textarea value={excluded} onChange={(e) => setExcluded(e.target.value)} /></label>
        </div>
      </section>

      <section className="ag-card">
        <h2>Intent scoring</h2>
        <div className="ag-form">
          <div className="row2">
            <label>High intent from<input type="number" value={s.thresholds.high} onChange={(e) => set("thresholds", { ...s.thresholds, high: Number(e.target.value) })} /></label>
            <label>Medium intent from<input type="number" value={s.thresholds.medium} onChange={(e) => set("thresholds", { ...s.thresholds, medium: Number(e.target.value) })} /></label>
          </div>
          <label>Signal half-life (days) <small>a signal counts half after this many days</small><input type="number" value={s.halfLifeDays} onChange={(e) => set("halfLifeDays", Number(e.target.value))} /></label>
          <div className="ag-weights">
            {(Object.keys(s.weights) as WeightKey[]).map((k) => (
              <label key={k}>
                {labels[k]}
                <input type="number" value={s.weights[k]} onChange={(e) => set("weights", { ...s.weights, [k]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
          <p className="ag-note">Each signal type adds at most 3× its weight. Score is capped at 100.</p>
          <div className="row2">
            <label>Pricing page pattern<input value={s.pagePatterns.pricing} onChange={(e) => set("pagePatterns", { ...s.pagePatterns, pricing: e.target.value })} /></label>
            <label>Contact / demo page pattern<input value={s.pagePatterns.contact} onChange={(e) => set("pagePatterns", { ...s.pagePatterns, contact: e.target.value })} /></label>
            <label>Case study page pattern<input value={s.pagePatterns.caseStudy} onChange={(e) => set("pagePatterns", { ...s.pagePatterns, caseStudy: e.target.value })} /></label>
            <label>Product page pattern<input value={s.pagePatterns.product} onChange={(e) => set("pagePatterns", { ...s.pagePatterns, product: e.target.value })} /></label>
          </div>
          <label className="ag-check"><input type="checkbox" checked={s.autoResearch} onChange={(e) => set("autoResearch", e.target.checked)} /> When a company reaches high intent, run research and prepare a draft page and outreach drafts automatically</label>
        </div>
      </section>

      <section className="ag-card">
        <h2>Notifications</h2>
        <div className="ag-form">
          <label className="ag-check"><input type="checkbox" checked={s.notifications.slack} onChange={(e) => set("notifications", { ...s.notifications, slack: e.target.checked })} /> Send the daily digest to Slack (needs SLACK_WEBHOOK_URL)</label>
          <label className="ag-check"><input type="checkbox" checked={s.notifications.email} onChange={(e) => set("notifications", { ...s.notifications, email: e.target.checked })} /> Send the daily digest by email (needs RESEND_API_KEY)</label>
          <div className="row2">
            <label>Digest email recipient<input type="email" value={s.notifications.emailTo} onChange={(e) => set("notifications", { ...s.notifications, emailTo: e.target.value })} /></label>
            <label>Delivery hour (UTC) <small>Vercel&apos;s free plan runs crons once a day; change the hour in vercel.json too</small><input type="number" min={0} max={23} value={s.notifications.deliveryHourUtc} onChange={(e) => set("notifications", { ...s.notifications, deliveryHourUtc: Number(e.target.value) })} /></label>
          </div>
        </div>
      </section>

      <div className="ag-row">
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
        {msg && <span className="small">{msg}</span>}
        {err && <span className="ag-err">{err}</span>}
      </div>
    </form>
  );
}
