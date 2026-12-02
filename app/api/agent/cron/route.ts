import { buildDigest, deliverDigest, recordDigest, takeSnapshot } from "@/lib/agent/digest";
import { mutateAgent, readAgent } from "@/lib/agent/store";

// Daily job (Vercel Cron, see vercel.json): snapshot every company's score, then send the
// digest. When CRON_SECRET is set, Vercel sends it as a bearer token and we require it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "unauthorised" }, { status: 401 });
  await mutateAgent((db) => takeSnapshot(db));
  const db = await readAgent();
  const d = buildDigest(db, "cron");
  await deliverDigest(db, d);
  await mutateAgent((x) => recordDigest(x, d));
  return Response.json({ ok: true, companies: d.items.length, slack: d.slack, email: d.email });
}
