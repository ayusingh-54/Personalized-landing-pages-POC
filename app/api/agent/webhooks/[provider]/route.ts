import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { autoPipeline } from "@/lib/agent/actions";
import { applyIdentification, normaliseIdentification } from "@/lib/agent/ingest";
import { allow } from "@/lib/agent/ratelimit";
import { audit, mutateAgent } from "@/lib/agent/store";

// Visitor identification webhook: POST /api/agent/webhooks/rb2b or /api/agent/webhooks/generic
// Auth (set VISITOR_ID_WEBHOOK_SECRET): either an HMAC-SHA256 hex signature of the raw body
// in "x-signature", or ?token=SECRET for providers that cannot sign requests.

function authorised(req: Request, raw: string): boolean {
  const secret = process.env.VISITOR_ID_WEBHOOK_SECRET;
  if (!secret) return false;
  const sig = req.headers.get("x-signature")?.replace(/^sha256=/, "");
  if (sig) {
    const expected = createHmac("sha256", secret).update(raw).digest("hex");
    return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  }
  const token = new URL(req.url).searchParams.get("token") ?? "";
  return token.length === secret.length && timingSafeEqual(Buffer.from(token), Buffer.from(secret));
}

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const provider = (await params).provider;
  if (!["rb2b", "generic"].includes(provider)) return Response.json({ error: "unknown provider" }, { status: 404 });
  if (!process.env.VISITOR_ID_WEBHOOK_SECRET) return Response.json({ error: "Webhook not configured: set VISITOR_ID_WEBHOOK_SECRET" }, { status: 503 });
  if (!(await allow(`webhook:${provider}`, 600, 60))) return Response.json({ error: "rate limited" }, { status: 429 });
  const raw = await req.text();
  if (raw.length > 50_000) return Response.json({ error: "too large" }, { status: 413 });
  if (!authorised(req, raw)) return Response.json({ error: "bad signature" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const result = await mutateAgent((db) => {
    const r = applyIdentification(db, normaliseIdentification(provider, body));
    audit(db, "webhook", `${provider}: ${r.match}${r.companyId ? "" : " (not identified)"}`);
    return r;
  });
  if (result.crossedHigh && result.companyId) {
    const id = result.companyId;
    after(() => autoPipeline(id));
  }
  return Response.json({ ok: true, match: result.match, companyId: result.companyId });
}
