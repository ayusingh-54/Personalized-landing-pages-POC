import { dashboardState } from "@/lib/view";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await dashboardState());
}
