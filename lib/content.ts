// The demo business ("Fernway", fictional) and its case study library.
// Fernway is a generic hiring platform for talent acquisition teams.
// This file is the ONLY source of facts the page writer may use.

export const BRAND = {
  name: "Fernway",
  tagline: "Hiring, together",
  oneLiner:
    "Fernway brings every open role, hiring manager and specialist recruiter into one workspace, so talent acquisition teams fill roles faster and spend less on agencies.",
  salesContact: { name: "Jordan Lee", title: "Account Executive", email: "jordan@fernway.example" },
};

export const INDUSTRIES = ["Manufacturing", "Healthcare", "Retail", "Logistics", "Software"] as const;
export type Industry = (typeof INDUSTRIES)[number];
export type IndustryOrOther = Industry | "Other";

export interface Metric {
  value: string;
  label: string;
}

export interface CaseStudy {
  id: string;
  client: string;
  industry: Industry;
  clientDescription: string;
  challenge: string;
  solution: string;
  results: Metric[];
  quote: { text: string; person: string; title: string };
  tags: string[];
  accent: string;
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: "harlow-precision",
    client: "Harlow Precision",
    industry: "Manufacturing",
    clientDescription: "A mid-sized maker of precision machined components with 3 plants in the US Midwest.",
    challenge:
      "Around 40 machinist and maintenance roles were open at any time across 3 plants. Each plant used its own agencies at 20% fees, and skilled roles took 62 days to fill.",
    solution:
      "Fernway gave the TA team and plant managers one shared pipeline for every role, and a vetted network of specialist manufacturing recruiters working to agreed fees.",
    results: [
      { value: "62 → 28 days", label: "time to fill skilled roles" },
      { value: "41%", label: "lower agency spend" },
      { value: "120", label: "skilled roles filled in year one" },
    ],
    quote: {
      text: "Plant managers finally see the same pipeline we do, and good candidates stopped slipping through.",
      person: "Dana Whitfield",
      title: "Head of Talent Acquisition, Harlow Precision",
    },
    tags: ["skilled trades", "multi-plant", "agency spend", "hiring managers", "time to fill", "specialist recruiters"],
    accent: "#B4572E",
  },
  {
    id: "meridale-health",
    client: "Meridale Health Network",
    industry: "Healthcare",
    clientDescription: "A regional network of 14 outpatient clinics and 2 surgical centres.",
    challenge:
      "Each of 16 sites hired nurses and clinical staff on its own. Candidates applied to several sites and were lost between them, and hiring a nurse took 45 days.",
    solution:
      "One hiring workspace across all sites, shared candidate profiles, and licence checks built into every hiring stage.",
    results: [
      { value: "45 → 21 days", label: "time to hire nurses" },
      { value: "$1.1M", label: "saved on agency staffing in year one" },
      { value: "94%", label: "offer acceptance rate" },
    ],
    quote: {
      text: "A nurse who applies to one clinic is now a candidate for all of them.",
      person: "Priya Raman",
      title: "VP People, Meridale Health Network",
    },
    tags: ["multi-location", "clinical hiring", "agency staffing", "compliance checks", "candidate experience"],
    accent: "#2F6F6A",
  },
  {
    id: "pantrygo-markets",
    client: "Pantrygo Markets",
    industry: "Retail",
    clientDescription: "A grocery chain with 62 stores across 3 states.",
    challenge:
      "Every holiday season the chain needed about 1,500 temporary hires across 62 stores, and store managers ran hiring from spreadsheets and paper forms.",
    solution:
      "Store-level job posting from a phone, shared shortlists between store managers and the central TA team, and one-click interview booking for candidates.",
    results: [
      { value: "1,500", label: "seasonal hires in 6 weeks" },
      { value: "9 → 3 days", label: "from application to offer" },
      { value: "50%", label: "less recruiter time per hire" },
    ],
    quote: {
      text: "Seasonal hiring used to take over our whole team. This year it was a normal month.",
      person: "Marcus Bell",
      title: "Director of Talent Acquisition, Pantrygo Markets",
    },
    tags: ["multi-store", "seasonal hiring", "high volume", "store managers", "interview scheduling"],
    accent: "#8A6A1F",
  },
  {
    id: "kestrel-freight",
    client: "Kestrel Freight",
    industry: "Logistics",
    clientDescription: "An asset-light freight brokerage and 3PL moving 4,000 loads a week.",
    challenge:
      "Kestrel needed around 300 drivers and warehouse staff a year. Most applicants dropped out during a slow, paper-based process, and hiring a driver took 18 days.",
    solution:
      "Mobile-first applications, automatic licence and background-check steps, and specialist logistics recruiters sharing one pipeline with the operations team.",
    results: [
      { value: "18 → 7 days", label: "time to hire drivers" },
      { value: "3x", label: "more qualified driver applicants" },
      { value: "60%", label: "fewer applicants dropping out" },
    ],
    quote: {
      text: "We were losing good drivers to whoever called them back first. Now that's us.",
      person: "Elena Ortiz",
      title: "VP People, Kestrel Freight",
    },
    tags: ["driver hiring", "high volume", "frontline roles", "candidate drop-off", "background checks"],
    accent: "#3B5B8C",
  },
  {
    id: "kitebase",
    client: "Kitebase",
    industry: "Software",
    clientDescription: "A Series C B2B software company with teams in 4 countries.",
    challenge:
      "Kitebase planned to grow from 300 to 700 people in 18 months. Hiring managers gave feedback in Slack threads and spreadsheets, and three different hiring tools didn't talk to each other.",
    solution:
      "One workspace for roles, scorecards and offers across every country, with hiring managers reviewing candidates and giving feedback straight from Slack.",
    results: [
      { value: "400", label: "hires in 18 months" },
      { value: "3", label: "separate hiring tools replaced" },
      { value: "6 weeks", label: "from kickoff to live" },
    ],
    quote: {
      text: "We doubled headcount without doubling the recruiting team.",
      person: "Sam Okafor",
      title: "Head of Talent Acquisition, Kitebase",
    },
    tags: ["fast growth", "multi-country", "hiring managers", "Slack feedback", "tool consolidation"],
    accent: "#6B4C9A",
  },
];

export const caseStudyById = (id: string) => CASE_STUDIES.find((c) => c.id === id);

export const PRICING = [
  {
    name: "Starter",
    price: "$900",
    period: "/month",
    blurb: "For teams with up to 10 open roles at a time.",
    features: ["Shared hiring pipeline", "Hiring manager scorecards", "Careers page and job board posting", "Interview scheduling"],
  },
  {
    name: "Growth",
    price: "$2,400",
    period: "/month",
    blurb: "For teams with up to 50 open roles at a time.",
    features: ["Everything in Starter", "Specialist recruiter network", "Multi-location hiring", "Slack and Teams feedback", "HRIS sync"],
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    blurb: "For high-volume and multi-country hiring.",
    features: ["Everything in Growth", "High-volume and seasonal hiring", "Compliance and background-check steps", "Dedicated implementation lead", "SSO and audit exports"],
  },
];
