import { after } from "next/server";
import { cookies } from "next/headers";
import { recordVisit, runGeneration } from "@/lib/pipeline";
import { readDB } from "@/lib/store";

// Page-view beacon from the demo website. The "visitor" cookie stands in for
// real visitor identification (RB2B, Clearbit Reveal etc.), which is out of scope.
export async function POST(req: Request) {
  const { path, sessionId } = (await req.json()) as { path: string; sessionId: string };
  const companyId = (await cookies()).get("pilot_visitor")?.value;
  if (!companyId || !path || !sessionId) return Response.json({ tracked: false });
  const db = await readDB();
  if (!db.companies.some((c) => c.id === companyId)) return Response.json({ tracked: false });
  const crossed = await recordVisit(companyId, path, `web-${sessionId}`);
  if (crossed) after(() => runGeneration(companyId));
  return Response.json({ tracked: true, crossed });
}
