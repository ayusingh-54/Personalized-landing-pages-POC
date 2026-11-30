import { after } from "next/server";
import { recordVisit, runGeneration } from "@/lib/pipeline";
import { newId } from "@/lib/store";

export async function POST(req: Request) {
  const { companyId, paths } = (await req.json()) as { companyId: string; paths: string[] };
  const sessionId = newId("sim");
  let crossed = false;
  for (const p of paths) crossed = (await recordVisit(companyId, p, sessionId)) || crossed;
  if (crossed) after(() => runGeneration(companyId));
  return Response.json({ crossed });
}
