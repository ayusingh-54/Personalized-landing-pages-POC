import { mutate } from "@/lib/store";

export async function POST(req: Request) {
  const body = (await req.json()) as { domain?: string; name?: string };
  const domain = (body.domain ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return Response.json({ error: "Enter a domain like acme.com" }, { status: 400 });
  const base = domain.split(".")[0];
  const name = body.name?.trim() || base.charAt(0).toUpperCase() + base.slice(1);
  const id = domain.replace(/[^a-z0-9]/g, "");
  const result = await mutate((db) => {
    if (db.companies.some((c) => c.id === id)) return { error: `${domain} is already tracked` };
    db.companies.push({ id, name, domain, status: "watching", addedLive: true });
    return { id };
  });
  return Response.json(result, { status: "error" in result ? 409 : 200 });
}
