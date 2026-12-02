import { AddCompany } from "@/components/agent/Forms";
import { CompanyTable, type Row } from "@/components/agent/CompanyTable";
import { readAgent } from "@/lib/agent/store";
import { ago, companyRows } from "@/lib/agent/view";

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const db = await readAgent();
  const rows: Row[] = companyRows(db).map((r) => ({
    id: r.c.id,
    name: r.c.name,
    domain: r.c.domain,
    logoUrl: r.c.logoUrl,
    demo: r.c.demo,
    industry: r.c.industry,
    employees: r.c.employees,
    location: r.c.location,
    score: r.s.score,
    category: r.s.category,
    trend: r.trend,
    prev: r.prev,
    fit: r.fit,
    websiteVisits: r.s.websiteVisits,
    social: r.s.socialEngagements,
    people: r.s.peopleCount,
    lastActivity: r.s.lastActivity,
    lastActivityLabel: ago(r.s.lastActivity),
    action: r.action,
    sources: r.sources,
    outreachStatus: r.outreachStatus,
  }));
  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Companies</h1>
          <p>Every company behind your website, social and newsletter signals. Companies are matched by domain only; a name alone never merges records.</p>
        </div>
        <AddCompany />
      </div>
      <CompanyTable rows={rows} initialCat={(await searchParams).cat} />
    </>
  );
}
