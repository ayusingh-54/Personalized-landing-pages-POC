import { after } from "next/server";
import { runGeneration, watchBuyer } from "@/lib/buyer-pipeline";

export async function POST(req: Request) {
  const { firmId, generate } = (await req.json()) as { firmId: string; generate?: boolean };
  const res = await watchBuyer(firmId, !!generate);
  if ("error" in res) return Response.json(res, { status: 400 });
  if (generate) after(() => runGeneration(res.companyId));
  return Response.json(res);
}
