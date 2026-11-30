import Link from "next/link";
import { CASE_STUDIES } from "@/lib/content";

export default function CaseStudies() {
  return (
    <section className="section">
      <p className="eyebrow">Customer stories</p>
      <h1 className="page-title">How finance teams run AP on Fernway</h1>
      <div className="cs-grid">
        {CASE_STUDIES.map((cs) => (
          <Link key={cs.id} href={`/case-studies/${cs.id}`} className="cs-card" style={{ ["--accent" as string]: cs.accent }}>
            <span className="cs-industry">{cs.industry}</span>
            <h3>{cs.client}</h3>
            <p>{cs.clientDescription}</p>
            <div className="cs-results">
              {cs.results.slice(0, 2).map((r) => (
                <div key={r.label}>
                  <strong>{r.value}</strong>
                  <span>{r.label}</span>
                </div>
              ))}
            </div>
            <span className="cs-more">Read the story →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
