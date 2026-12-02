import Link from "next/link";
import { Act } from "@/components/agent/Act";
import { readAgent } from "@/lib/agent/store";
import { ago } from "@/lib/agent/view";

export default async function PeoplePage() {
  const db = await readAgent();
  const co = (id?: string | null) => (id ? db.companies.find((c) => c.id === id) : undefined);
  const last = (pid: string) => db.signals.filter((s) => s.personId === pid).reduce<string | undefined>((m, s) => (!m || s.at > m ? s.at : m), undefined);
  const count = (pid: string) => db.signals.filter((s) => s.personId === pid).length;
  const uncertain = db.people.filter((p) => !p.companyId && p.possibleCompanyId);
  const people = [...db.people].sort((a, b) => count(b.id) - count(a.id));

  return (
    <>
      <div className="ag-head">
        <div>
          <h1>People</h1>
          <p>People who engaged on LinkedIn, Instagram or the newsletter, people a visitor-ID provider identified, and leaders found on a company&apos;s own team page. A company name alone is never treated as a match: you confirm those below.</p>
        </div>
      </div>

      {uncertain.length > 0 && (
        <section className="ag-card">
          <h2>Uncertain matches ({uncertain.length})</h2>
          <table className="ag-table">
            <tbody>
              {uncertain.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>, {p.title}
                    <div className="small muted">Source said &quot;{p.companyName}&quot; but gave no domain · {p.source}</div>
                  </td>
                  <td>Possible: <Link className="ag-link" href={`/agent/companies/${p.possibleCompanyId}`}>{co(p.possibleCompanyId)?.name}</Link> ({co(p.possibleCompanyId)?.domain})</td>
                  <td className="num">
                    <span className="ag-row" style={{ justifyContent: "flex-end" }}>
                      <Act action="confirm_person" payload={{ personId: p.id, companyId: p.possibleCompanyId }} variant="primary">Confirm match</Act>
                      <Act action="reject_person" payload={{ personId: p.id }}>Not the same</Act>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="ag-card ag-scroll" style={{ padding: 0 }}>
        <table className="ag-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Company</th>
              <th>Source</th>
              <th className="num">Confidence</th>
              <th className="num">Engagements</th>
              <th>Last activity</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  <b>{p.name}</b> {p.demo && <span className="ag-tag demo">Demo</span>}
                  <div className="small muted">{p.title || "Title unknown"}</div>
                </td>
                <td>
                  {p.companyId ? (
                    <Link className="ag-link" href={`/agent/companies/${p.companyId}`}>{co(p.companyId)?.name}</Link>
                  ) : p.possibleCompanyId ? (
                    <span className="ag-tag warn">Uncertain</span>
                  ) : (
                    <span className="muted small">{p.companyName ?? "No company"}</span>
                  )}
                </td>
                <td className="small">{p.source}</td>
                <td className="num">{Math.round(p.confidence * 100)}%</td>
                <td className="num">{count(p.id)}</td>
                <td className="small">{ago(last(p.id))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
