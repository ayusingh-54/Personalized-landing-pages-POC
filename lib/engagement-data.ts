// Sample newsletter + LinkedIn engagement data for the Buyer Finder agent.
// Every company and person here is fictional (".example" domains), so no real
// person's activity is invented. In production this would come from the
// newsletter platform (opens, clicks, replies) and LinkedIn page analytics.

export type Region = "North America" | "UK & Europe" | "APAC";

export interface Firm {
  id: string;
  name: string;
  domain: string;
  industry: string; // free text, mapped onto our industries by the ICP
  employees: number;
  region: Region;
  ats: string; // current hiring system (ATS or HRIS)
  description: string;
  flags?: ("competitor" | "agency" | "customer")[];
}

export interface Person {
  id: string;
  name: string;
  title: string;
  firmId: string | null; // null = individual with no company
}

export type EngagementType =
  | "newsletter_open"
  | "newsletter_click"
  | "newsletter_reply"
  | "linkedin_like"
  | "linkedin_comment"
  | "linkedin_repost"
  | "linkedin_follow"
  | "linkedin_profile_visit";

export interface EngagementEvent {
  id: string;
  personId: string;
  firmId: string | null;
  channel: "newsletter" | "linkedin";
  type: EngagementType;
  ref: string; // issue, post or link the action was on
  topic?: "pricing" | "case-study" | "product" | "blog";
  at: string;
}

export const NEWSLETTER_ISSUES = [
  { id: "nl-1", title: "The real cost of an unfilled role", daysAgo: 40 },
  { id: "nl-2", title: "Getting hiring managers to give feedback on time", daysAgo: 33 },
  { id: "nl-3", title: "Agency fees: what TA leaders are paying in 2026", daysAgo: 26 },
  { id: "nl-4", title: "Why candidates drop out (and when)", daysAgo: 19 },
  { id: "nl-5", title: "New: Fernway pricing by open roles", daysAgo: 12 },
  { id: "nl-6", title: "Hiring drivers before your competitors call them back", daysAgo: 5 },
];

const LINKS = {
  pricing: { ref: "Link: Pricing page", topic: "pricing" as const },
  "case-study": { ref: "Link: customer story", topic: "case-study" as const },
  product: { ref: "Link: product tour", topic: "product" as const },
  blog: { ref: "Link: blog article", topic: "blog" as const },
};

export const LINKEDIN_POSTS = [
  { id: "li-1", title: "Harlow Precision cut time to fill from 62 days to 28", daysAgo: 38 },
  { id: "li-2", title: "Poll: how many interview rounds does one hire need?", daysAgo: 31 },
  { id: "li-3", title: "400 hires in 18 months: the Kitebase story", daysAgo: 24 },
  { id: "li-4", title: "Video: a hiring manager scorecard in 30 seconds", daysAgo: 17 },
  { id: "li-5", title: "We're hiring a TA solutions consultant", daysAgo: 10 },
  { id: "li-6", title: "Kestrel Freight now hires drivers in 7 days, not 18", daysAgo: 3 },
];

export const FIRMS: Firm[] = [
  { id: "corbel", name: "Corbel Industrial", domain: "corbelindustrial.example", industry: "Industrial manufacturing", employees: 1200, region: "North America", ats: "SAP SuccessFactors", description: "Corbel Industrial makes pumps, valves and flow-control parts across four plants." },
  { id: "bluewater", name: "Bluewater Cold Chain", domain: "bluewatercold.example", industry: "Logistics", employees: 850, region: "North America", ats: "Workday", description: "Bluewater Cold Chain runs temperature-controlled freight and warehousing for food brands." },
  { id: "ridgeline", name: "Ridgeline Orthopedic Partners", domain: "ridgelineortho.example", industry: "Healthcare", employees: 640, region: "North America", ats: "iCIMS", description: "Ridgeline Orthopedic Partners operates 11 orthopedic clinics and a surgery centre." },
  { id: "marlow", name: "Marlow & Finch Home", domain: "marlowfinch.example", industry: "Retail", employees: 2300, region: "North America", ats: "UKG Pro", description: "Marlow & Finch Home is a home goods retailer with 48 stores and an online shop." },
  { id: "tessellate", name: "Tessellate Software", domain: "tessellate.example", industry: "Software", employees: 380, region: "North America", ats: "Workday", description: "Tessellate Software builds scheduling software for field service teams." },
  { id: "helix", name: "Helix Distribution", domain: "helixdistribution.example", industry: "Wholesale distribution and logistics", employees: 1500, region: "North America", ats: "Spreadsheets and email", description: "Helix Distribution supplies electrical parts to contractors from 9 warehouses." },
  { id: "ostara", name: "Ostara Foods", domain: "ostarafoods.example", industry: "Food manufacturing", employees: 420, region: "UK & Europe", ats: "BambooHR", description: "Ostara Foods produces chilled ready meals for UK supermarkets." },
  { id: "pinecrest", name: "Pinecrest Senior Living", domain: "pinecrestliving.example", industry: "Healthcare", employees: 3100, region: "North America", ats: "UKG Pro", description: "Pinecrest Senior Living runs 22 assisted-living communities." },
  { id: "arbor", name: "Arbor Dental Group", domain: "arbordental.example", industry: "Healthcare", employees: 210, region: "North America", ats: "Spreadsheets and email", description: "Arbor Dental Group is a network of 15 dental practices." },
  { id: "halcyon", name: "Halcyon Freight Systems", domain: "halcyonfreight.example", industry: "Logistics", employees: 6500, region: "UK & Europe", ats: "SAP SuccessFactors", description: "Halcyon Freight Systems is a road freight and customs broker operating across Europe." },
  { id: "vantage", name: "Vantage Robotics", domain: "vantagerobotics.example", industry: "Manufacturing", employees: 90, region: "North America", ats: "Spreadsheets and email", description: "Vantage Robotics builds small warehouse robots." },
  { id: "nimbus", name: "Nimbus Learning", domain: "nimbuslearning.example", industry: "Education", employees: 300, region: "APAC", ats: "BambooHR", description: "Nimbus Learning runs online tutoring programs." },
  { id: "crumb", name: "Crumb & Co Bakery", domain: "crumbandco.example", industry: "Retail", employees: 14, region: "North America", ats: "Spreadsheets and email", description: "Crumb & Co is a two-location neighbourhood bakery." },
  { id: "ledgerlab", name: "Stafflab Recruitment", domain: "stafflab.example", industry: "Recruitment agency", employees: 60, region: "North America", ats: "BambooHR", description: "Stafflab Recruitment is a recruitment agency placing finance and operations staff.", flags: ["agency"] },
  { id: "payquill", name: "Hireloop", domain: "hireloop.example", industry: "Software", employees: 240, region: "North America", ats: "Workday", description: "Hireloop sells applicant tracking software.", flags: ["competitor"] },
  { id: "kitebase", name: "Kitebase", domain: "kitebase.example", industry: "Software", employees: 700, region: "North America", ats: "Workday", description: "Kitebase is a B2B software company and an existing Fernway customer.", flags: ["customer"] },
];

type Spec = {
  person: Person;
  opens?: number;
  clicks?: (keyof typeof LINKS)[];
  replies?: number;
  likes?: number;
  comments?: number;
  reposts?: number;
  follows?: number;
  visits?: number; // LinkedIn company page / profile visits
  lastDaysAgo: number; // most recent activity
};

const p = (id: string, name: string, title: string, firmId: string | null): Person => ({ id, name, title, firmId });

const SPECS: Spec[] = [
  // Corbel: buying committee forming, pricing clicks, recent
  { person: p("corbel-1", "Dana Kowalski", "Head of Talent Acquisition", "corbel"), opens: 6, clicks: ["pricing", "pricing", "case-study"], visits: 3, likes: 2, lastDaysAgo: 2 },
  { person: p("corbel-2", "Marcus Lee", "Chief People Officer", "corbel"), opens: 3, visits: 4, likes: 1, lastDaysAgo: 4 },
  { person: p("corbel-3", "Priya Shah", "Recruiter", "corbel"), opens: 5, clicks: ["product"], comments: 2, likes: 3, follows: 1, lastDaysAgo: 3 },
  // Bluewater: logistics, reacting to driver-hiring content, reply
  { person: p("bluewater-1", "Elliot Grant", "VP People", "bluewater"), opens: 5, clicks: ["case-study", "pricing"], replies: 1, visits: 2, lastDaysAgo: 1 },
  { person: p("bluewater-2", "Hannah Ruiz", "Talent Acquisition Partner", "bluewater"), opens: 4, likes: 3, comments: 1, reposts: 1, lastDaysAgo: 3 },
  // Ridgeline: healthcare, steady
  { person: p("ridgeline-1", "Dr. Omar Haddad", "Chief Operating Officer", "ridgeline"), opens: 4, clicks: ["case-study"], visits: 2, lastDaysAgo: 6 },
  { person: p("ridgeline-2", "Leah Morgan", "HR Manager", "ridgeline"), opens: 5, likes: 2, follows: 1, lastDaysAgo: 8 },
  // Marlow & Finch: retail, mostly LinkedIn
  { person: p("marlow-1", "Grace Whitaker", "Director of Talent Acquisition", "marlow"), likes: 4, comments: 2, visits: 3, follows: 1, lastDaysAgo: 5 },
  { person: p("marlow-2", "Tom Becker", "HR Coordinator", "marlow"), opens: 3, lastDaysAgo: 12 },
  // Tessellate: software, adjacent industry
  { person: p("tessellate-1", "Nina Alvarez", "Head of Talent", "tessellate"), opens: 5, clicks: ["pricing"], likes: 2, lastDaysAgo: 7 },
  // Helix: great fit, barely engaged
  { person: p("helix-1", "Robert Chen", "HR Director", "helix"), opens: 2, lastDaysAgo: 18 },
  // Ostara: UK, food manufacturing
  { person: p("ostara-1", "Fiona Clarke", "People Director", "ostara"), opens: 4, clicks: ["blog"], likes: 2, visits: 1, lastDaysAgo: 9 },
  // Pinecrest: big healthcare, coordinator-level interest only
  { person: p("pinecrest-1", "Sam Patel", "Recruitment Coordinator", "pinecrest"), opens: 6, clicks: ["product"], likes: 3, lastDaysAgo: 4 },
  { person: p("pinecrest-2", "Karen Doyle", "HR Generalist", "pinecrest"), opens: 3, lastDaysAgo: 15 },
  // Arbor: small healthcare
  { person: p("arbor-1", "Jasmine Wu", "Practice HR Manager", "arbor"), opens: 4, clicks: ["pricing"], lastDaysAgo: 10 },
  // Halcyon: big EU logistics, old activity
  { person: p("halcyon-1", "Lukas Brandt", "Head of Talent Acquisition", "halcyon"), opens: 3, likes: 2, visits: 1, lastDaysAgo: 27 },
  // Vantage: small manufacturer, enthusiastic
  { person: p("vantage-1", "Chris Ortega", "Co-founder & COO", "vantage"), opens: 6, clicks: ["pricing"], likes: 4, comments: 1, lastDaysAgo: 3 },
  // Nimbus: wrong industry and region
  { person: p("nimbus-1", "Aiko Tanaka", "HR Manager", "nimbus"), opens: 5, likes: 2, lastDaysAgo: 6 },
  // Crumb: far too small
  { person: p("crumb-1", "Ben Marsh", "Owner", "crumb"), opens: 6, likes: 5, comments: 2, lastDaysAgo: 2 },
  // Stafflab: recruitment agency, very engaged (a partner, not a buyer)
  { person: p("ledgerlab-1", "Olivia Stone", "Partner", "ledgerlab"), opens: 6, clicks: ["pricing", "case-study", "product"], likes: 6, comments: 4, reposts: 2, visits: 5, lastDaysAgo: 1 },
  { person: p("ledgerlab-2", "Ravi Menon", "Senior Consultant", "ledgerlab"), opens: 5, likes: 3, visits: 2, lastDaysAgo: 2 },
  // Hireloop: competitor watching us
  { person: p("payquill-1", "Derek Hall", "Product Marketing Manager", "payquill"), opens: 6, clicks: ["pricing", "pricing", "product"], visits: 6, likes: 1, lastDaysAgo: 1 },
  // Kitebase: existing customer
  { person: p("kitebase-1", "Sam Okafor", "Head of Talent Acquisition", "kitebase"), opens: 5, likes: 3, reposts: 1, lastDaysAgo: 3 },
  // Individuals with no company
  { person: p("ind-1", "Jordan Price", "HR student", null), opens: 6, likes: 6, comments: 3, lastDaysAgo: 1 },
  { person: p("ind-2", "Mia Kaur", "Open to work: recruiter", null), opens: 4, likes: 4, visits: 2, lastDaysAgo: 2 },
];

export const PEOPLE: Person[] = SPECS.map((s) => s.person);

/** Expands the compact specs into dated events, relative to `now`. Deterministic. */
export function buildEngagementEvents(now = Date.now()): EngagementEvent[] {
  const events: EngagementEvent[] = [];
  const iso = (daysAgo: number, hour: number) => new Date(now - daysAgo * 86_400_000 + hour * 3_600_000).toISOString();
  let n = 0;
  const push = (s: Spec, e: Omit<EngagementEvent, "id" | "personId" | "firmId">) =>
    events.push({ id: `eng-${n++}`, personId: s.person.id, firmId: s.person.firmId, ...e });

  for (const s of SPECS) {
    // newsletter: opens on the most recent issues the person could have received
    const issues = NEWSLETTER_ISSUES.filter((i) => i.daysAgo >= s.lastDaysAgo).slice(-(s.opens ?? 0));
    const recentIssues = issues.length ? issues : NEWSLETTER_ISSUES.slice(-1);
    issues.forEach((i, k) => push(s, { channel: "newsletter", type: "newsletter_open", ref: i.title, at: iso(Math.max(s.lastDaysAgo, i.daysAgo - 0.3), 9 + k) }));
    (s.clicks ?? []).forEach((c, k) => {
      const i = recentIssues[Math.max(0, recentIssues.length - 1 - k)];
      push(s, { channel: "newsletter", type: "newsletter_click", ref: `${LINKS[c].ref} (in "${i.title}")`, topic: LINKS[c].topic, at: iso(Math.max(s.lastDaysAgo, i.daysAgo - 0.3), 10 + k) });
    });
    for (let k = 0; k < (s.replies ?? 0); k++) {
      const i = recentIssues[recentIssues.length - 1];
      push(s, { channel: "newsletter", type: "newsletter_reply", ref: `Reply to "${i.title}"`, at: iso(s.lastDaysAgo, 11) });
    }
    // LinkedIn: spread over the posts published before their last activity
    const posts = LINKEDIN_POSTS.filter((x) => x.daysAgo >= s.lastDaysAgo);
    const post = (k: number) => posts[(posts.length - 1 - (k % Math.max(posts.length, 1)) + posts.length) % Math.max(posts.length, 1)] ?? LINKEDIN_POSTS[0];
    const li = (type: EngagementType, count = 0, offset = 0) => {
      for (let k = 0; k < count; k++) {
        const target = post(k + offset);
        push(s, { channel: "linkedin", type, ref: type === "linkedin_profile_visit" || type === "linkedin_follow" ? "Fernway LinkedIn page" : target.title, at: iso(Math.max(s.lastDaysAgo, target.daysAgo - 0.5 - k * 0.1), 14 + k) });
      }
    };
    li("linkedin_like", s.likes);
    li("linkedin_comment", s.comments, 1);
    li("linkedin_repost", s.reposts, 2);
    li("linkedin_follow", s.follows, 3);
    for (let k = 0; k < (s.visits ?? 0); k++) {
      push(s, { channel: "linkedin", type: "linkedin_profile_visit", ref: "Fernway LinkedIn page", at: iso(s.lastDaysAgo + k * 2.5, 16) });
    }
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

export const firmById = (id: string) => FIRMS.find((f) => f.id === id);
export const personById = (id: string) => PEOPLE.find((x) => x.id === id);
