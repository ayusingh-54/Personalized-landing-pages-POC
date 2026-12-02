import Link from "next/link";
import { DraftEditor } from "@/components/agent/Forms";
import { readAgent } from "@/lib/agent/store";

export default async function OutreachPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const db = await readAgent();
  const status = (await searchParams).status ?? "draft";
  const list = db.outreach.filter((o) => (status === "all" ? true : o.status === status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const co = (id: string) => db.companies.find((c) => c.id === id);
  const contact = (o: (typeof list)[number]) => db.people.find((p) => p.id === o.personId)?.name ?? db.research.find((r) => r.companyId === o.companyId)?.recommended_person?.name;
  const tabs = ["draft", "approved", "contacted", "rejected", "all"];
  const n = (s: string) => (s === "all" ? db.outreach.length : db.outreach.filter((o) => o.status === s).length);
  const byCompany = [...new Set(list.map((o) => o.companyId))];

  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Outreach</h1>
          <p>Every message is a draft until you approve it, and nothing is ever sent from here. Approve, send it yourself from your own email or LinkedIn, then mark it contacted and record the outcome.</p>
        </div>
      </div>
      <div className="ag-filters">
        {tabs.map((t) => (
          <Link key={t} href={`/agent/outreach?status=${t}`} className={`btn btn-small ${t === status ? "" : "btn-ghost"}`}>
            {t[0].toUpperCase() + t.slice(1)} ({n(t)})
          </Link>
        ))}
      </div>
      {!list.length && <p className="ag-empty">Nothing here.</p>}
      {byCompany.map((id) => (
        <section className="ag-card" key={id}>
          <h3 style={{ marginBottom: 10 }}>
            <Link href={`/agent/companies/${id}`} className="ag-link">{co(id)?.name ?? "Deleted company"}</Link> {co(id)?.demo && <span className="ag-tag demo">Demo</span>}
          </h3>
          {list.filter((o) => o.companyId === id).map((o) => <DraftEditor key={o.id} o={o} contact={contact(o)} />)}
        </section>
      ))}
    </>
  );
}
