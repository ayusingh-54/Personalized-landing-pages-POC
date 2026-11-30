import { after } from "next/server";
import { markGenerating, runGeneration } from "@/lib/pipeline";

export async function POST(req: Request) {
  const { companyId } = (await req.json()) as { companyId: string };
  await markGenerating(companyId, "Generation started manually");
  after(() => runGeneration(companyId));
  return Response.json({ ok: true });
}
