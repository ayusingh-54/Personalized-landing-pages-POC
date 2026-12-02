import type { Industry } from "./content";
import type { Firm, Person } from "./engagement-data";

// A dummy ideal customer profile for Fernway. Weights add up to 100.
export const ICP = {
  name: "Mid-market finance teams with heavy invoice volume",
  industries: { target: ["Manufacturing", "Logistics", "Healthcare", "Retail"] as Industry[], adjacent: ["Software"] as Industry[] },
  employees: { ideal: [200, 5000] as [number, number], ok: [100, 20000] as [number, number] },
  regions: { target: ["North America"], ok: ["UK & Europe"] },
  erps: { supported: /SAP|NetSuite|Sage|Dynamics/i, basic: /QuickBooks|Xero/i },
  personas: {
    decisionMaker: /\b(CFO|Chief Financial|VP,? Finance|Vice President.*Finance|Controller|Finance Director|Director of Finance|Head of Finance)/i,
    influencer: /(Accounts Payable|\bAP\b|Payables|Finance Manager|Accountant|FP&A|Procurement)/i,
  },
  exclude: {
    flags: { competitor: "Competitor", agency: "Consultancy or agency (partner, not buyer)", customer: "Existing customer" } as Record<string, string>,
    person: /(student|intern|open to work|job seeker)/i,
  },
  weights: { industry: 30, size: 25, region: 15, erp: 15, persona: 15 },
};

export const ICP_SUMMARY = [
  { label: "Industry", value: "Manufacturing, logistics, healthcare, retail (software counts half)", points: ICP.weights.industry },
  { label: "Company size", value: "200 to 5,000 employees (100 to 20,000 counts half)", points: ICP.weights.size },
  { label: "Region", value: "North America (UK & Europe counts half)", points: ICP.weights.region },
  { label: "ERP", value: "SAP, NetSuite, Sage or Dynamics (QuickBooks/Xero counts a third)", points: ICP.weights.erp },
  { label: "Who is engaging", value: "CFO, VP Finance, Controller, Head of Finance (AP and finance staff count half)", points: ICP.weights.persona },
];

export const ICP_EXCLUSIONS = ["Competitors", "Consultancies and agencies", "Existing customers", "Students and job seekers", "Individuals with no company"];

export type Persona = "decision-maker" | "influencer" | "other";

export function personaOf(title: string): Persona {
  if (ICP.personas.decisionMaker.test(title)) return "decision-maker";
  if (ICP.personas.influencer.test(title)) return "influencer";
  return "other";
}

export function mapIndustry(free: string): Industry | "Other" {
  const s = free.toLowerCase();
  if (/manufactur|industrial|food production/.test(s)) return "Manufacturing";
  if (/logistic|freight|distribution|shipping|warehous/.test(s)) return "Logistics";
  if (/health|clinic|dental|medical|senior living|care/.test(s)) return "Healthcare";
  if (/retail|store|grocer|ecommerce/.test(s)) return "Retail";
  if (/software|saas/.test(s)) return "Software";
  return "Other";
}

export interface FitCriterion {
  label: string;
  points: number;
  max: number;
  detail: string;
}

export function scoreFit(firm: Firm, engagedPeople: Person[]): { score: number; criteria: FitCriterion[] } {
  const w = ICP.weights;
  const industry = mapIndustry(firm.industry);
  const ind = ICP.industries.target.includes(industry as Industry) ? w.industry : ICP.industries.adjacent.includes(industry as Industry) ? w.industry / 2 : 0;
  const [iLo, iHi] = ICP.employees.ideal;
  const [oLo, oHi] = ICP.employees.ok;
  const size = firm.employees >= iLo && firm.employees <= iHi ? w.size : firm.employees >= oLo && firm.employees <= oHi ? w.size / 2 : 0;
  const region = ICP.regions.target.includes(firm.region) ? w.region : ICP.regions.ok.includes(firm.region) ? w.region / 2 : 0;
  const erp = ICP.erps.supported.test(firm.erp) ? w.erp : ICP.erps.basic.test(firm.erp) ? Math.round(w.erp / 3) : 0;
  const personas = engagedPeople.map((x) => personaOf(x.title));
  const persona = personas.includes("decision-maker") ? w.persona : personas.includes("influencer") ? w.persona / 2 : 0;
  const criteria: FitCriterion[] = [
    { label: "Industry", points: ind, max: w.industry, detail: `${firm.industry} (${industry})` },
    { label: "Size", points: size, max: w.size, detail: `${firm.employees.toLocaleString("en-US")} employees` },
    { label: "Region", points: region, max: w.region, detail: firm.region },
    { label: "ERP", points: erp, max: w.erp, detail: firm.erp },
    {
      label: "Persona",
      points: persona,
      max: w.persona,
      detail: personas.includes("decision-maker") ? "Decision-maker engaging" : personas.includes("influencer") ? "Only AP/finance staff engaging" : "No finance roles engaging",
    },
  ];
  return { score: Math.round(criteria.reduce((s, c) => s + c.points, 0)), criteria };
}
