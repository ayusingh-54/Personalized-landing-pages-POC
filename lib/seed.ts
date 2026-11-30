import { checkGrounding } from "./grounding";
import type { Company, DB, Enrichment, LandingPage, PageContent, VisitEvent } from "./types";

// Sample visitor data. Real companies are used as sample prospects so the enrichment
// step can fetch their live homepages; the visit history itself is invented.

export const logoFor = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;

const COMPANIES: Omit<Company, "status">[] = [
  {
    id: "graco",
    name: "Graco",
    domain: "graco.com",
    profile: { description: "Graco designs and manufactures fluid handling systems and components for industrial, construction and automotive markets.", industry: "Manufacturing" },
  },
  {
    id: "allbirds",
    name: "Allbirds",
    domain: "allbirds.com",
    profile: { description: "Allbirds makes footwear and apparel from natural materials, sold online and in its own retail stores.", industry: "Retail" },
  },
  {
    id: "flexport",
    name: "Flexport",
    domain: "flexport.com",
    profile: { description: "Flexport is a technology-driven freight forwarder and supply chain platform for importers and exporters.", industry: "Logistics" },
  },
  {
    id: "onemedical",
    name: "One Medical",
    domain: "onemedical.com",
    profile: { description: "One Medical is a membership-based primary care practice offering in-office and virtual care.", industry: "Healthcare" },
  },
  {
    id: "sprouts",
    name: "Sprouts Farmers Market",
    domain: "sprouts.com",
    profile: { description: "Sprouts Farmers Market is a specialty grocery retailer focused on fresh, natural and organic food.", industry: "Retail" },
  },
  {
    id: "linear",
    name: "Linear",
    domain: "linear.app",
    profile: { description: "Linear is a project and issue tracking tool used by software product teams.", industry: "Software" },
  },
  {
    id: "lincolnelectric",
    name: "Lincoln Electric",
    domain: "lincolnelectric.com",
    profile: { description: "Lincoln Electric designs and manufactures welding, cutting and joining products.", industry: "Manufacturing" },
  },
];

// [companyId, sessionKey, hoursAgo, path]
const VISITS: [string, string, number, string][] = [
  ["graco", "g1", 146, "/"],
  ["graco", "g1", 145.9, "/case-studies"],
  ["graco", "g1", 145.8, "/case-studies/harlow-precision"],
  ["graco", "g2", 74, "/pricing"],
  ["graco", "g3", 26, "/pricing"],

  ["allbirds", "a1", 120, "/"],
  ["allbirds", "a1", 119.9, "/pricing"],
  ["allbirds", "a2", 50, "/case-studies/pantrygo-markets"],
  ["allbirds", "a2", 49.9, "/pricing"],
  ["allbirds", "a3", 9, "/case-studies/kitebase"],

  // Live demo: one more pricing view pushes Flexport over the threshold (45 -> 70)
  ["flexport", "f1", 52, "/"],
  ["flexport", "f1", 51.9, "/case-studies/kestrel-freight"],
  ["flexport", "f2", 5, "/pricing"],

  // Live demo: needs a case study read and a second pricing view (35 -> 75)
  ["onemedical", "o1", 98, "/"],
  ["onemedical", "o1", 97.9, "/pricing"],
  ["onemedical", "o2", 20, "/"],

  ["sprouts", "s1", 70, "/"],
  ["sprouts", "s2", 30, "/pricing"],

  ["linear", "l1", 60, "/"],
  ["linear", "l1", 59.9, "/case-studies"],

  ["lincolnelectric", "le1", 33, "/case-studies/harlow-precision"],
];

const PREGENERATED: Record<string, PageContent> = {
  graco: {
    industry: "Manufacturing",
    companySummary: "Graco designs and manufactures fluid handling systems and components for industrial, construction and automotive markets.",
    headline: "Graco, approve supplier invoices in days, not weeks",
    subheadline:
      "Harlow Precision cut invoice cycle time from 11 days to 2 and captured $410K in early-payment discounts. Here's how the same approach could work for Graco's AP team.",
    painPoints: [
      { title: "Three-way matching by hand", detail: "Tying each supplier invoice back to a purchase order and a goods receipt manually slows every approval." },
      { title: "Discount windows closing", detail: "Long approval cycles mean early-payment discounts can expire before invoices are released." },
      { title: "Invoices from many sites", detail: "Plants and entities that each receive invoices in their own formats make it hard to see what is waiting." },
    ],
    caseStudies: [
      { id: "harlow-precision", whyRelevant: "A components manufacturer running high-volume PO matching across several plants. You read this story on an earlier visit." },
      { id: "kitebase", whyRelevant: "Shows multi-entity, multi-currency AP in one system, relevant when invoices flow through more than one legal entity." },
    ],
    selectionReason:
      "Harlow Precision is the manufacturing case study and Graco already read it. Kitebase covers multi-entity, multi-currency AP, which suits a company operating internationally.",
  },
  allbirds: {
    industry: "Retail",
    companySummary: "Allbirds makes footwear and apparel from natural materials, sold online and in its own retail stores.",
    headline: "Allbirds, keep AP calm when volume peaks",
    subheadline:
      "Pantrygo Markets prevented $230K in duplicate payments and handled 40% more invoice volume with the same team. Here's what that could look like at Allbirds.",
    painPoints: [
      { title: "Invoices from every channel", detail: "Suppliers, logistics partners and store locations each invoice differently, which makes duplicates easy to miss." },
      { title: "Seasonal spikes", detail: "Launches and holiday trading bring bursts of invoices without extra AP headcount." },
      { title: "Close pressure", detail: "Chasing approvals and missing invoices can push month-end close later than it should be." },
    ],
    caseStudies: [
      { id: "pantrygo-markets", whyRelevant: "A multi-location retailer handling seasonal peaks and duplicate invoices. You read this one on a recent visit." },
      { id: "kitebase", whyRelevant: "Multi-entity, multi-currency AP synced with the ERP, useful when you operate in more than one country. You read this one too." },
    ],
    selectionReason:
      "Pantrygo Markets is the retail case study and Allbirds read it before a pricing visit. Kitebase was their most recent read and covers multi-entity AP.",
  },
};

function enrichmentFor(c: Omit<Company, "status">, at: string): Enrichment {
  return {
    name: c.name,
    domain: c.domain,
    logoUrl: logoFor(c.domain),
    description: c.profile!.description,
    industry: c.profile!.industry,
    source: "cache",
    fetchedAt: at,
  };
}

export function buildSeed(now = Date.now()): DB {
  const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();
  const events: VisitEvent[] = VISITS.map(([companyId, s, h, path], i) => ({
    id: `seed-${i}`,
    companyId,
    sessionId: `seed-${s}`,
    path,
    at: iso(h),
  }));

  const pages: LandingPage[] = [];
  const companies: Company[] = COMPANIES.map((c) => {
    const content = PREGENERATED[c.id];
    if (!content) return { ...c, status: "watching" };
    const at = iso(c.id === "graco" ? 25.9 : 8.9);
    const slug = `${c.id}-${c.id === "graco" ? "7f3a" : "c21e"}`;
    const enrichment = enrichmentFor(c, at);
    pages.push({
      slug,
      companyId: c.id,
      createdAt: at,
      writer: "pre-generated",
      attempts: 1,
      content,
      grounding: checkGrounding(content, c.name),
      enrichment,
    });
    return { ...c, status: "ready", pageSlug: slug, highIntentAt: at, enrichment };
  });

  return {
    version: 1,
    companies,
    events,
    pages,
    notifications: pages.map((p, i) => ({
      id: `seed-n${i}`,
      companyId: p.companyId,
      kind: "page_ready" as const,
      message: `${companies.find((c) => c.id === p.companyId)!.name} is high intent. Their page is ready.`,
      url: `/for/${p.slug}`,
      at: p.createdAt,
      slack: "not_configured" as const,
    })),
  };
}
