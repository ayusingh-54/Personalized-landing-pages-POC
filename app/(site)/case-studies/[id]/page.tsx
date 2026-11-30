import Link from "next/link";
import { notFound } from "next/navigation";
import { CASE_STUDIES, caseStudyById } from "@/lib/content";

export function generateStaticParams() {
  return CASE_STUDIES.map((c) => ({ id: c.id }));
}

export default async function CaseStudyPage({ params }: { params: Promise<{ id: string }> }) {
  const cs = caseStudyById((await params).id);
  if (!cs) notFound();
  return (
    <article className="section cs-detail" style={{ ["--accent" as string]: cs.accent }}>
      <Link href="/case-studies" className="back">
        ← All customer stories
      </Link>
      <span className="cs-industry">{cs.industry}</span>
      <h1 className="page-title">{cs.client}</h1>
      <p className="lede">{cs.clientDescription}</p>
      <div className="cs-results big">
        {cs.results.map((r) => (
          <div key={r.label}>
            <strong>{r.value}</strong>
            <span>{r.label}</span>
          </div>
        ))}
      </div>
      <div className="cs-body">
        <h3>The challenge</h3>
        <p>{cs.challenge}</p>
        <h3>What changed</h3>
        <p>{cs.solution}</p>
        <blockquote>
          “{cs.quote.text}”
          <cite>
            {cs.quote.person}, {cs.quote.title}
          </cite>
        </blockquote>
      </div>
    </article>
  );
}
