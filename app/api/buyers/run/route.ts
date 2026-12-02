import { after } from "next/server";
import { runBuyerAnalysis, startBuyerRun } from "@/lib/buyer-pipeline";

export async function POST() {
  const id = await startBuyerRun();
  if (!id) return Response.json({ error: "An analysis is already running" }, { status: 409 });
  after(() => runBuyerAnalysis(id));
  return Response.json({ id });
}
