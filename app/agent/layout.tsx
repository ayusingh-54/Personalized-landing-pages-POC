import type { Metadata } from "next";
import Link from "next/link";
import { AgentNav } from "@/components/agent/AgentNav";
import { FernMark } from "@/components/FernMark";
import { readAgent } from "@/lib/agent/store";
import { env } from "@/lib/agent/view";
import "./agent.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buyer Intent Agent", robots: { index: false } };

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const db = await readAgent();
  const e = env(db);
  const badges = {
    "/agent/outreach": db.outreach.filter((o) => o.status === "draft").length,
    "/agent/people": db.people.filter((p) => !p.companyId && p.possibleCompanyId).length,
  };
  return (
    <div className="ag">
      <aside className="ag-side">
        <Link href="/agent" className="ag-brand">
          <FernMark size={24} />
          <span>
            Buyer Intent Agent
            <small>{db.settings.business.name}</small>
          </span>
        </Link>
        <AgentNav badges={badges} />
        <div className="ag-side-foot">
          <span className={`ag-pill ${e.ai ? "on" : ""}`}>{e.ai ? `AI: Claude (${e.model})` : "AI: rules only (no key)"}</span>
          <span className="ag-pill">Storage: {e.storage === "redis" ? "Upstash Redis" : "local file"}</span>
          {e.hasDemo && <span className="ag-pill demo">Demo data loaded</span>}
          <Link href="/dashboard" className="ag-side-link">← Landing page demo</Link>
          <Link href="/" className="ag-side-link" target="_blank">Fernway website ↗</Link>
        </div>
      </aside>
      <main className="ag-main">
        {e.hasDemo && (
          <div className="ag-demo-banner">
            Sample data: companies marked <span className="ag-tag demo">Demo</span> are fictional (.example domains). Remove them under Install &amp; integrations.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
