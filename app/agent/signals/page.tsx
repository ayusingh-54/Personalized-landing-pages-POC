import Link from "next/link";
import { CsvImport } from "@/components/agent/Forms";
import { SOURCE_LABEL, fmtDateTime } from "@/components/agent/bits";
import { CSV_COLUMNS } from "@/lib/agent/ingest";
import { readAgent } from "@/lib/agent/store";
import { ago } from "@/lib/agent/view";

const SAMPLE = `${CSV_COLUMNS.join(",")}
linkedin,${new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)},Ana Lopes,VP Finance,Granite Peak Foods,granitepeakfoods.example,,comment,post-sample-1,Kestrel Freight caught $1.2M in carrier billing errors
linkedin,${new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)},Ana Lopes,VP Finance,Granite Peak Foods,granitepeakfoods.example,,like,post-sample-2,Video: matching an invoice in 4 seconds
linkedin,${new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)},Raj Iyer,Accounts Payable Manager,Granite Peak Foods,granitepeakfoods.example,,like,post-sample-1,Kestrel Freight caught $1.2M in carrier billing errors
instagram,${new Date().toISOString().slice(0, 10)},granitepeak_finance,,Granite Peak Foods,granitepeakfoods.example,,comment,ig-post-1,Month-end close tips
newsletter,${new Date().toISOString().slice(0, 10)},Ana Lopes,VP Finance,Granite Peak Foods,ana@granitepeakfoods.example,,click,nl-5,Pricing link
linkedin,${new Date().toISOString().slice(0, 10)},Tom Reyes,Controller,Bluewater Cold Chain,,,comment,post-sample-3,Poll: how many approvals does one invoice need?`;

export default async function SignalsPage() {
  const db = await readAgent();
  const co = (id: string | null) => (id ? db.companies.find((c) => c.id === id) : undefined);
  const person = (id: string | null) => (id ? db.people.find((p) => p.id === id) : undefined);
  const signals = [...db.signals].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 150);
  const bySource = Object.entries(db.signals.reduce<Record<string, number>>((m, s) => ({ ...m, [s.source]: (m[s.source] ?? 0) + 1 }), {}));
  const visitors = { total: db.visitors.length, company: db.visitors.filter((v) => v.match === "company").length, person: db.visitors.filter((v) => v.match === "person").length, anonymous: db.visitors.filter((v) => v.match === "anonymous").length, uncertain: db.visitors.filter((v) => v.match === "uncertain").length };

  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Signals</h1>
          <p>Raw activity from every source, after de-duplication. Website visits come from the tracking snippet and the visitor-ID provider; social and newsletter engagement comes from CSV import (LinkedIn and Instagram do not allow automated collection).</p>
        </div>
      </div>

      <div className="ag-stats">
        {bySource.map(([k, n]) => (
          <div className="ag-stat" key={k}><b>{n}</b><span>{SOURCE_LABEL[k]} signals</span></div>
        ))}
        <div className="ag-stat"><b>{visitors.company + visitors.person}</b><span>Identified visitors</span></div>
        <div className="ag-stat"><b>{visitors.anonymous}</b><span>Anonymous visitors</span></div>
        <div className="ag-stat"><b>{visitors.uncertain}</b><span>Uncertain visitors</span></div>
      </div>

      <div className="ag-grid2">
        <section className="ag-card ag-scroll" style={{ padding: 0 }}>
          <table className="ag-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Source</th>
                <th>Signal</th>
                <th>Company</th>
                <th>Person</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((s) => (
                <tr key={s.id}>
                  <td className="small" style={{ whiteSpace: "nowrap" }} title={fmtDateTime(s.at)}>{ago(s.at)}</td>
                  <td><span className={`ag-dot ${s.source}`} style={{ display: "inline-block", marginRight: 6 }} />{SOURCE_LABEL[s.source]}</td>
                  <td className="small">{s.type.replace(/_/g, " ")}</td>
                  <td>{co(s.companyId) ? <Link className="ag-link" href={`/agent/companies/${s.companyId}`}>{co(s.companyId)!.name}</Link> : <span className="ag-tag">{person(s.personId)?.possibleCompanyId ? "Uncertain" : "Anonymous"}</span>}</td>
                  <td className="small">{person(s.personId)?.name ?? <span className="muted">-</span>}</td>
                  <td className="small muted">{s.title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div>
          <section className="ag-card">
            <h2>Import social or newsletter engagement</h2>
            <p className="small" style={{ marginBottom: 10 }}>
              Columns: <code>{CSV_COLUMNS.join(", ")}</code>. Engagement: like, comment, repost, follow, page_visit (LinkedIn); like, comment (Instagram); open, click, reply (newsletter). A row needs a company domain (or work email) to match a company; a company name alone becomes an uncertain match for you to confirm.
            </p>
            <CsvImport sample={SAMPLE} />
            <p className="ag-note">The sample CSV uses fictional .example companies.</p>
          </section>
          <section className="ag-card">
            <h2>Where the CSV comes from</h2>
            <ul className="ag-bullets small">
              <li>LinkedIn: from a post&apos;s reactions and comments list (copied by a page admin), or the Community Management API once LinkedIn approves your app.</li>
              <li>Instagram: comments on your Business account&apos;s posts via the Instagram Graph API (needs a Meta app), or exported by hand.</li>
              <li>Newsletter: your email platform&apos;s engagement export (opens, clicks, replies).</li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
