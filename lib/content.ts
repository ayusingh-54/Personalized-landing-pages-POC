// The demo business ("Fernway") and its case study library.
// This file is the ONLY source of facts the page writer may use.

export const BRAND = {
  name: "Fernway",
  tagline: "Accounts payable on autopilot",
  oneLiner:
    "Fernway captures every supplier invoice, matches it, routes it for approval and gets it paid, so finance teams stop keying data and start controlling spend.",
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
      "9,000 supplier invoices a month arrived as PDFs and paper, and every one needed a manual three-way match against purchase orders and goods receipts. Approval took 11 days on average, so early-payment discounts were routinely missed.",
    solution:
      "Fernway captures invoices from email and supplier portals, matches them to purchase orders and receipts in the ERP automatically, and routes only the exceptions to buyers.",
    results: [
      { value: "11 → 2 days", label: "invoice cycle time" },
      { value: "78%", label: "of invoices processed touch-free" },
      { value: "$410K", label: "in early-payment discounts captured in year one" },
    ],
    quote: {
      text: "Our AP team stopped chasing paper and started managing suppliers.",
      person: "Dana Whitfield",
      title: "Controller, Harlow Precision",
    },
    tags: ["purchase orders", "three-way match", "ERP", "supplier invoices", "early-payment discounts", "multi-plant"],
    accent: "#B4572E",
  },
  {
    id: "meridale-health",
    client: "Meridale Health Network",
    industry: "Healthcare",
    clientDescription: "A regional network of 14 outpatient clinics and 2 surgical centres.",
    challenge:
      "Invoices for medical supplies, equipment servicing and contractors arrived at 16 different locations. Approvals moved by email and took 16 days, and auditors flagged gaps in the approval trail.",
    solution:
      "One central invoice inbox, approval rules by facility and spend category, and a complete audit trail on every invoice.",
    results: [
      { value: "16 → 3 days", label: "approval cycle" },
      { value: "$14.20 → $3.10", label: "cost per invoice" },
      { value: "Zero", label: "AP audit findings in the first annual audit after go-live" },
    ],
    quote: {
      text: "For the first time, I can show an auditor who approved what, and when, in seconds.",
      person: "Priya Raman",
      title: "VP Finance, Meridale Health Network",
    },
    tags: ["multi-location", "approvals", "audit trail", "compliance", "decentralised spend"],
    accent: "#2F6F6A",
  },
  {
    id: "pantrygo-markets",
    client: "Pantrygo Markets",
    industry: "Retail",
    clientDescription: "A grocery chain with 62 stores across 3 states.",
    challenge:
      "Store managers received vendor invoices directly, peak seasons doubled invoice volume, and duplicate invoices regularly slipped through to payment.",
    solution:
      "Store-level invoice capture from a phone, duplicate detection on every invoice, and a self-service portal where vendors check payment status.",
    results: [
      { value: "$230K", label: "in duplicate payments prevented in year one" },
      { value: "9 → 4 days", label: "month-end close" },
      { value: "40%", label: "more invoice volume handled with the same team" },
    ],
    quote: {
      text: "Holiday season used to mean overtime for AP. This year it was a normal month.",
      person: "Marcus Bell",
      title: "Director of Accounting, Pantrygo Markets",
    },
    tags: ["multi-store", "seasonal peaks", "duplicate payments", "vendor management", "month-end close"],
    accent: "#8A6A1F",
  },
  {
    id: "kestrel-freight",
    client: "Kestrel Freight",
    industry: "Logistics",
    clientDescription: "An asset-light freight brokerage and 3PL moving 4,000 loads a week.",
    challenge:
      "Carrier invoices carried accessorial charges such as detention, lumper fees and fuel surcharges that didn't match the rate confirmation. Checking them by hand took a team of 5 people full time.",
    solution:
      "Fernway reads each carrier invoice, compares every line with the rate confirmation and proof of delivery, and flags discrepancies before anything is paid.",
    results: [
      { value: "$1.2M", label: "in billing discrepancies caught in year one" },
      { value: "3x", label: "faster carrier invoice processing" },
      { value: "60%", label: "fewer carrier payment disputes" },
    ],
    quote: {
      text: "We were paying for detention that never happened. Now we catch it before the money leaves.",
      person: "Elena Ortiz",
      title: "CFO, Kestrel Freight",
    },
    tags: ["carrier invoices", "accessorial charges", "rate confirmations", "freight audit", "high volume"],
    accent: "#3B5B8C",
  },
  {
    id: "kitebase",
    client: "Kitebase",
    industry: "Software",
    clientDescription: "A Series C B2B software company with 6 legal entities in 4 countries.",
    challenge:
      "Fast growth meant SaaS subscriptions, contractors and cloud bills spread across entities and currencies, all tracked in spreadsheets. Month-end close took 12 days.",
    solution:
      "Multi-entity, multi-currency AP in one place, synced with the ERP, with budget owners approving spend straight from Slack.",
    results: [
      { value: "12 → 5 days", label: "month-end close" },
      { value: "3", label: "separate AP and approval tools replaced" },
      { value: "6 weeks", label: "from kickoff to live" },
    ],
    quote: {
      text: "We doubled headcount and didn't add a single person to AP.",
      person: "Sam Okafor",
      title: "Head of Finance Operations, Kitebase",
    },
    tags: ["multi-entity", "multi-currency", "SaaS spend", "fast growth", "Slack approvals"],
    accent: "#6B4C9A",
  },
];

export const caseStudyById = (id: string) => CASE_STUDIES.find((c) => c.id === id);

export const PRICING = [
  {
    name: "Starter",
    price: "$1,200",
    period: "/month",
    blurb: "For teams processing up to 1,000 invoices a month.",
    features: ["Email and PDF invoice capture", "Two-step approvals", "QuickBooks and Xero sync", "Vendor payment status emails"],
  },
  {
    name: "Growth",
    price: "$3,400",
    period: "/month",
    blurb: "For teams processing up to 5,000 invoices a month.",
    features: ["Everything in Starter", "PO and receipt matching", "Duplicate detection", "NetSuite, Sage Intacct and SAP Business One sync", "Slack and Teams approvals"],
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    blurb: "For multi-entity and high-volume finance teams.",
    features: ["Everything in Growth", "Multi-entity and multi-currency", "Carrier and freight invoice audit", "Dedicated implementation lead", "SSO and audit exports"],
  },
];
