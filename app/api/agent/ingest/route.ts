import { after } from "next/server";
import { cookies } from "next/headers";
import { autoPipeline } from "@/lib/agent/actions";
import { ingestWebsite, type WebEvent } from "@/lib/agent/ingest";
import { allow } from "@/lib/agent/ratelimit";
import { mutateAgent, readAgent } from "@/lib/agent/store";
import { readDB } from "@/lib/store";

// Receives beacons from the tracking snippet (any origin). Validates the site key,
// rate-limits per visitor and IP, drops duplicates, and identifies the company with the
// configured provider. Crossing the high-intent threshold queues research and drafts.

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(req: Request) {
  let ev: WebEvent;
  try {
    const raw = await req.text();
    if (raw.length > 4000) return json({ error: "too large" }, 413);
    ev = JSON.parse(raw);
  } catch {
    return json({ error: "bad json" }, 400);
  }
  if (typeof ev.vid !== "string" || typeof ev.path !== "string" || typeof ev.url !== "string" || ev.vid.length > 80 || ev.path.length > 500) return json({ error: "invalid event" }, 400);
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!(await allow(`ingest:${ip}:${ev.vid}`, 120, 600))) return json({ error: "rate limited" }, 429);

  const settings = (await readAgent()).settings;
  if (ev.site !== settings.siteKey) return json({ error: "unknown site key" }, 403);

  // Demo only: on our own demo site, the "Browsing as" bar stands in for identification.
  let demoBarDomain: string | undefined;
  const pv = (await cookies()).get("pilot_visitor")?.value;
  if (pv && settings.identification.provider === "mock") demoBarDomain = (await readDB()).companies.find((c) => c.id === pv)?.domain;

  const result = await mutateAgent((db) => ingestWebsite(db, { ...ev, sid: String(ev.sid ?? "").slice(0, 80) }, { demoBarDomain }));
  if (result.crossedHigh && result.companyId) {
    const id = result.companyId;
    after(() => autoPipeline(id));
  }
  return json({ ok: true, stored: result.stored, match: result.match });
}
