import Link from "next/link";
import { BRAND, CASE_STUDIES } from "@/lib/content";

const STEPS = [
  ["Capture", "Invoices from email, PDFs, paper and supplier portals land in one inbox."],
  ["Match", "Line items are matched to purchase orders, receipts and contracts automatically."],
  ["Approve", "Rules route each invoice to the right approver, in Slack, Teams or email."],
  ["Pay", "Approved invoices sync to your ERP and go out on schedule."],
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Accounts payable automation</p>
        <h1>Every invoice captured, matched, approved and paid.</h1>
        <p className="lede">{BRAND.oneLiner}</p>
        <div className="hero-actions">
          <Link href="/pricing" className="btn">See pricing</Link>
          <Link href="/case-studies" className="btn btn-ghost">Read customer stories</Link>
        </div>
      </section>

      <section className="band">
        <div className="steps">
          {STEPS.map(([t, d], i) => (
            <div key={t} className="step">
              <span className="step-n">0{i + 1}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Results our customers have published</h2>
        <div className="metric-strip">
          {CASE_STUDIES.map((cs) => (
            <Link key={cs.id} href={`/case-studies/${cs.id}`} className="metric-tile" style={{ borderTopColor: cs.accent }}>
              <strong>{cs.results[0].value}</strong>
              <span>{cs.results[0].label}</span>
              <em>
                {cs.client} · {cs.industry}
              </em>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
