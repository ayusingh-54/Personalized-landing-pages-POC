import type { Category } from "@/lib/agent/scoring";

export function Score({ n, category }: { n: number; category: Category }) {
  return (
    <span className="ag-score">
      <b>{n}</b>
      <span className={`ag-bar ${category === "High" ? "hi" : ""}`}>
        <i style={{ width: `${n}%` }} />
      </span>
    </span>
  );
}

export function Cat({ c }: { c: Category }) {
  return <span className={`ag-tag ${c}`}>{c}</span>;
}

export function Trend({ d, prev }: { d: number; prev?: number }) {
  if (prev == null || d === 0) return null;
  return <span className={`ag-trend ${d > 0 ? "up" : "down"}`}>{d > 0 ? `▲${d}` : `▼${-d}`}</span>;
}

export const SOURCE_LABEL: Record<string, string> = { website: "Website", linkedin: "LinkedIn", instagram: "Instagram", newsletter: "Newsletter", "visitor-id": "Visitor ID" };

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
