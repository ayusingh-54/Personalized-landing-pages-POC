import { sendSlack } from "@/lib/notify";
import { mutate, newId } from "@/lib/store";

export async function POST(req: Request) {
  const { slug, slot, name } = (await req.json()) as { slug: string; slot: string; name: string };
  if (!slug || !slot) return Response.json({ error: "Missing slot" }, { status: 400 });
  const res = await mutate((db) => {
    const page = db.pages.find((p) => p.slug === slug);
    if (!page) return null;
    page.booking = { slot, name: name || "Someone", at: new Date().toISOString() };
    const company = db.companies.find((c) => c.id === page.companyId)!;
    return { company, page };
  });
  if (!res) return Response.json({ error: "Page not found" }, { status: 404 });
  const message = `${name || "Someone"} from ${res.company.name} booked a call for ${slot}.`;
  const slack = await sendSlack(message, `/for/${slug}`);
  await mutate((db) => {
    db.notifications.push({ id: newId("n"), companyId: res.company.id, kind: "call_booked", message, url: `/for/${slug}`, at: new Date().toISOString(), slack });
  });
  return Response.json({ ok: true });
}
