import { after } from "next/server";
import { handleAction } from "@/lib/agent/actions";
import { allow } from "@/lib/agent/ratelimit";

export const maxDuration = 300;

// Owner actions from the dashboard: research, drafts, approvals, outcomes, settings, imports.
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!(await allow(`action:${ip}`, 120, 60))) return Response.json({ error: "Too many requests, slow down" }, { status: 429 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  try {
    const result = await handleAction(String(body.action ?? ""), body, (fn) => after(fn));
    return Response.json({ ok: true, result: result ?? null });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
