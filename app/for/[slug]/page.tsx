import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Booking } from "@/components/Booking";
import { CompanyLogo } from "@/components/CompanyLogo";
import { FernMark } from "@/components/FernMark";
import { BRAND, caseStudyById, type CaseStudy } from "@/lib/content";
import { readDB } from "@/lib/store";

export const dynamic = "force-dynamic";

async function getPage(slug: string) {
  const db = await readDB();
  return db.pages.find((p) => p.slug === slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const page = await getPage((await params).slug);
  return { title: page ? `${BRAND.name} for ${page.enrichment.name}` : BRAND.name, robots: { index: false } };
}

function nextSlots(): string[] {
  const out: string[] = [];
  const d = new Date();
  while (out.length < 6) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    out.push(`${day}, 10:00`, `${day}, 14:30`);
  }
  return out.slice(0, 6);
}

export default async function LandingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }) {
  const page = await getPage((await params).slug);
  if (!page) notFound();
  // Agent pages are drafts until the owner approves them; the owner previews with ?preview=1
  const draft = page.published === false;
  if (draft && (await searchParams).preview !== "1") notFound();
  const { content: c, enrichment: e } = page;
  const studies = c.caseStudies
    .map((s) => ({ cs: caseStudyById(s.id), why: s.whyRelevant }))
    .filter((x): x is { cs: CaseStudy; why: string } => !!x.cs);
  const industryLabel = c.industry === "Other" ? "" : `${c.industry.toLowerCase()} `;

  return (
    <div className="lp">
      {draft && <div className="lp-draft">Draft preview. Not published: the public link stays offline until the owner approves this page.</div>}
      <header className="lp-top">
        <div className="lp-lockup">
          <span className="lp-fern">
            <FernMark size={30} />
          </span>
          <span className="lp-x">×</span>
          <CompanyLogo src={e.logoUrl} name={e.name} domain={e.domain} size={30} />
          <span className="lp-for">
            Prepared for <strong>{e.name}</strong>
          </span>
        </div>
        <a href="#book" className="btn btn-small">Book a call</a>
      </header>

      <section className="lp-hero">
        <p className="eyebrow">For the {e.name} finance team</p>
        <h1>{c.headline}</h1>
        <p className="lede">{c.subheadline}</p>
        <div className="hero-actions">
          <a href="#book" className="btn">Book a 20-minute call</a>
          <a href="#stories" className="btn btn-ghost">See the customer stories</a>
        </div>
      </section>

      <section className="lp-section">
        <h2>Where AP tends to get stuck for {industryLabel}teams like yours</h2>
        <div className="pains">
          {c.painPoints.map((p, i) => (
            <div key={p.title} className="pain">
              <span className="pain-n">{String(i + 1).padStart(2, "0")}</span>
              <h3>{p.title}</h3>
              <p>{p.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-section" id="stories">
        <h2>Two customers who solved the same problems</h2>
        <div className="lp-stories">
          {studies.map(({ cs, why }) => (
            <article key={cs.id} className="story" style={{ ["--accent" as string]: cs.accent }}>
              <div className="story-head">
                <span className="cs-industry">{cs.industry}</span>
                <h3>{cs.client}</h3>
                <p className="story-desc">{cs.clientDescription}</p>
              </div>
              <p className="story-why">
                <span>Why this one</span>
                {why}
              </p>
              <div className="cs-results">
                {cs.results.map((r) => (
                  <div key={r.label}>
                    <strong>{r.value}</strong>
                    <span>{r.label}</span>
                  </div>
                ))}
              </div>
              <p className="story-text">
                <strong>Challenge.</strong> {cs.challenge}
              </p>
              <p className="story-text">
                <strong>What changed.</strong> {cs.solution}
              </p>
              <blockquote>
                “{cs.quote.text}”<cite>{cs.quote.person}, {cs.quote.title}</cite>
              </blockquote>
            </article>
          ))}
        </div>
      </section>

      <section className="lp-section lp-book" id="book">
        <div>
          <h2>See what this would look like at {e.name}</h2>
          <p className="lede">
            A 20-minute call with {BRAND.salesContact.name}, {BRAND.salesContact.title}. We'll walk through how {e.name}'s invoices flow today and where
            the approach from these stories fits.
          </p>
        </div>
        <Booking slug={page.slug} slots={nextSlots()} rep={BRAND.salesContact.name} company={e.name} existing={page.booking?.slot} />
      </section>

      <footer className="lp-footer">
        <span>
          Prepared for {e.name} by {BRAND.name}. Customer results are taken from published {BRAND.name} case studies.
        </span>
        <span>{BRAND.name} is a fictional company created for this demo.</span>
      </footer>
    </div>
  );
}
