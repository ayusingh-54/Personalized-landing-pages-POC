import { SettingsForm } from "@/components/agent/Forms";
import { LABELS } from "@/lib/agent/scoring";
import { readAgent } from "@/lib/agent/store";
import type { WeightKey } from "@/lib/agent/types";

export default async function SettingsPage() {
  const db = await readAgent();
  const labels = Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [k, v[0][0].toUpperCase() + v[0].slice(1)])) as Record<WeightKey, string>;
  return (
    <>
      <div className="ag-head">
        <div>
          <h1>ICP &amp; settings</h1>
          <p>Your business, ideal customer profile, scoring weights and notifications. Scoring, research and outreach all read these settings.</p>
        </div>
      </div>
      <SettingsForm settings={db.settings} labels={labels} />
    </>
  );
}
