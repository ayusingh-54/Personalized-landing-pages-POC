import { aiEnabled } from "@/lib/ai-writer";
import { ENGAGEMENT_RULES, TIER_RULES } from "@/lib/buyers";
import { buildEngagementEvents, firmById, LINKEDIN_POSTS, NEWSLETTER_ISSUES, PEOPLE, personById } from "@/lib/engagement-data";
import { ICP, ICP_EXCLUSIONS, ICP_SUMMARY } from "@/lib/icp";
import { readDB } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await readDB();
  const events = buildEngagementEvents();
  const count = (t: string) => events.filter((e) => e.type === t).length;
  return Response.json({
    run: db.buyerRun ?? null,
    ai: aiEnabled(),
    icp: { name: ICP.name, criteria: ICP_SUMMARY, exclusions: ICP_EXCLUSIONS },
    engagementRules: ENGAGEMENT_RULES,
    tierRules: TIER_RULES,
    sources: {
      newsletter: { issues: NEWSLETTER_ISSUES.length, opens: count("newsletter_open"), clicks: count("newsletter_click"), replies: count("newsletter_reply") },
      linkedin: { posts: LINKEDIN_POSTS.length, likes: count("linkedin_like"), comments: count("linkedin_comment"), reposts: count("linkedin_repost"), follows: count("linkedin_follow"), visits: count("linkedin_profile_visit") },
      people: PEOPLE.length,
      website: db.companies.length,
    },
    recent: events.slice(0, 30).map((e) => {
      const p = personById(e.personId)!;
      return { at: e.at, channel: e.channel, type: e.type, ref: e.ref, person: p.name, title: p.title, company: e.firmId ? firmById(e.firmId)?.name : null };
    }),
    watched: Object.fromEntries(db.companies.map((c) => [c.id, { status: c.status, pageSlug: c.pageSlug }])),
  });
}
