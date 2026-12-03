import Link from "next/link";
import { BRAND, CASE_STUDIES } from "@/lib/content";

const STEPS = [
  ["Open", "Every role, from every site and hiring manager, lands in one shared pipeline."],
  ["Source", "Your careers page, job boards and specialist recruiters feed candidates into it."],
  ["Decide", "Hiring managers review candidates and give feedback in Slack, Teams or email."],
  ["Hire", "Offers go out fast, and new hires sync to your HRIS."],
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Hiring platform for talent teams</p>
        <h1>Every role opened, sourced, decided and filled.</h1>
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
