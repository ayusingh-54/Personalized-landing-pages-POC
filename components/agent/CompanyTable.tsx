"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { Cat, Score, SOURCE_LABEL, Trend } from "./bits";
import type { Category } from "@/lib/agent/scoring";

export interface Row {
  id: string;
  name: string;
  domain: string;
  logoUrl?: string;
  demo?: boolean;
  industry?: string;
  employees?: number;
  location?: string;
  score: number;
  category: Category;
  trend: number;
  prev?: number;
  fit: number;
  websiteVisits: number;
  social: number;
  people: number;
  lastActivity?: string;
  lastActivityLabel: string;
  action: string;
  sources: string[];
  outreachStatus: string;
}

export function CompanyTable({ rows, initialCat }: { rows: Row[]; initialCat?: string }) {
  const [cat, setCat] = useState(initialCat ?? "");
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const [size, setSize] = useState("");
  const [location, setLocation] = useState("");
  const [source, setSource] = useState("");
  const [days, setDays] = useState("");
  const [out, setOut] = useState("");

  const opts = (f: (r: Row) => string | undefined) => [...new Set(rows.map(f).filter((x): x is string => !!x))].sort();
  const shown = useMemo(
    () =>
      rows.filter((r) => {
        if (cat && r.category !== cat) return false;
        if (q && !`${r.name} ${r.domain}`.toLowerCase().includes(q.toLowerCase())) return false;
        if (industry && r.industry !== industry) return false;
        if (location && r.location !== location) return false;
        if (source && !r.sources.includes(source)) return false;
        if (out && r.outreachStatus !== out) return false;
        if (size) {
          const n = r.employees;
          if (n == null) return size === "unknown";
          if (size === "unknown") return false;
          const [a, b] = size.split("-").map(Number);
          if (n < a || n > b) return false;
        }
        if (days) {
          if (!r.lastActivity) return false;
          if (Date.now() - new Date(r.lastActivity).getTime() > Number(days) * 86_400_000) return false;
        }
        return true;
      }),
    [rows, cat, q, industry, size, location, source, days, out],
  );

  return (
    <>
      <div className="ag-filters">
        <input placeholder="Search name or domain" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All intent</option>
          {["High", "Medium", "Low", "Excluded"].map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={industry} onChange={(e) => setIndustry(e.target.value)}>
          <option value="">All industries</option>
          {opts((r) => r.industry).map((x) => <option key={x}>{x}</option>)}
        </select>
        <select value={size} onChange={(e) => setSize(e.target.value)}>
          <option value="">Any size</option>
          <option value="1-199">1–199</option>
          <option value="200-999">200–999</option>
          <option value="1000-4999">1,000–4,999</option>
          <option value="5000-10000000">5,000+</option>
          <option value="unknown">Unknown</option>
        </select>
        <select value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Any location</option>
          {opts((r) => r.location).map((x) => <option key={x}>{x}</option>)}
        </select>
        <select value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Any signal source</option>
          {Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="">Any activity date</option>
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <select value={out} onChange={(e) => setOut(e.target.value)}>
          <option value="">Any outreach status</option>
          {opts((r) => r.outreachStatus).map((x) => <option key={x}>{x}</option>)}
        </select>
        <span className="muted small">{shown.length} of {rows.length}</span>
      </div>
      <div className="ag-card ag-scroll" style={{ padding: 0 }}>
        <table className="ag-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Industry</th>
              <th>Intent</th>
              <th>Category</th>
              <th className="num">ICP fit</th>
              <th className="num">Site visits</th>
              <th className="num">Social</th>
              <th className="num">People</th>
              <th>Last activity</th>
              <th>Recommended action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="ag-co">
                    <CompanyLogo src={r.logoUrl} name={r.name} domain={r.domain} size={30} />
                    <div>
                      <Link href={`/agent/companies/${r.id}`}>{r.name}</Link> {r.demo && <span className="ag-tag demo">Demo</span>}
                      <small>{r.domain}</small>
                    </div>
                  </div>
                </td>
                <td className="small">{r.industry ?? <span className="muted">Unknown</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <Score n={r.score} category={r.category} /> <Trend d={r.trend} prev={r.prev} />
                </td>
                <td><Cat c={r.category} /></td>
                <td className="num">{r.fit}</td>
                <td className="num">{r.websiteVisits}</td>
                <td className="num">{r.social}</td>
                <td className="num">{r.people}</td>
                <td className="small" style={{ whiteSpace: "nowrap" }}>{r.lastActivityLabel}</td>
                <td className="small">{r.action}</td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={10} className="ag-empty">No companies match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
