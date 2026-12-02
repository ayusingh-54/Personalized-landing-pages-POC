import Link from "next/link";
import { Act } from "@/components/agent/Act";
import { fmtDateTime } from "@/components/agent/bits";
import { readAgent } from "@/lib/agent/store";
import { readDB } from "@/lib/store";

export default async function PagesPage() {
  const [db, legacy] = await Promise.all([readAgent(), readDB()]);
  const pages = legacy.pages.filter((p) => p.companyId.startsWith("agent-")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const co = (legacyId: string) => db.companies.find((c) => `agent-${c.id}` === legacyId);
  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Landing pages</h1>
          <p>Personalised pages built from the fixed page template and the case study library, with every claim fact-checked. Pages start as offline drafts; the public link only works after you approve and publish.</p>
        </div>
      </div>
      <section className="ag-card ag-scroll" style={{ padding: 0 }}>
        <table className="ag-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Headline</th>
              <th>Writer</th>
              <th>Fact check</th>
              <th>Status</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pages.map((p) => {
              const c = co(p.companyId);
              return (
                <tr key={p.slug}>
                  <td>{c ? <Link className="ag-link" href={`/agent/companies/${c.id}`}>{c.name}</Link> : p.enrichment.name}</td>
                  <td className="small">{p.content.headline}</td>
                  <td className="small">{p.writer === "claude" ? "Claude" : "Rules"}</td>
                  <td className="small">{p.grounding.checks.filter((x) => x.ok).length}/{p.grounding.checks.length}</td>
                  <td>{p.published === false ? <span className="ag-tag draft">Draft</span> : <span className="ag-tag ok">Published</span>}</td>
                  <td className="small">{fmtDateTime(p.createdAt)}</td>
                  <td>
                    <span className="ag-row">
                      <a className="ag-link" href={`/for/${p.slug}?preview=1`} target="_blank" rel="noreferrer">Preview</a>
                      {c && p.published === false && <Act action="publish_page" payload={{ companyId: c.id, published: true }} variant="link" confirm="Publish this page?">Publish</Act>}
                      {c && p.published !== false && <Act action="publish_page" payload={{ companyId: c.id, published: false }} variant="link">Unpublish</Act>}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!pages.length && (
              <tr>
                <td colSpan={7} className="ag-empty">No pages yet. Generate one from a company, or let the high-intent trigger create one.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <p className="ag-note">The pre-built demo pages for the website-visitor demo live on the <Link className="ag-link" href="/dashboard">landing page demo</Link>.</p>
    </>
  );
}
