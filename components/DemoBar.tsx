"use client";
import { useEffect, useState } from "react";

type Co = { id: string; name: string; summary: { score: number }; status: string };

function readCookie() {
  return document.cookie.match(/(?:^|; )pilot_visitor=([^;]*)/)?.[1] ?? "";
}

export function DemoBar() {
  const [companies, setCompanies] = useState<Co[]>([]);
  const [visitor, setVisitor] = useState("");
  useEffect(() => {
    setVisitor(readCookie());
    const load = () =>
      fetch("/api/state")
        .then((r) => r.json())
        .then((s) => setCompanies(s.companies))
        .catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);
  const choose = (id: string) => {
    document.cookie = `pilot_visitor=${id}; path=/; max-age=${id ? 86400 : 0}`;
    sessionStorage.removeItem("pilot_session");
    setVisitor(id);
  };
  return (
    <div className="demo-bar">
      <span className="demo-tag">Demo</span>
      <label>
        Browsing as
        <select value={visitor} onChange={(e) => choose(e.target.value)}>
          <option value="">Anonymous visitor (not tracked)</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · score {c.summary.score}
            </option>
          ))}
        </select>
      </label>
      <span className="demo-hint">Page views are credited to this company, standing in for visitor identification.</span>
      <a href="/dashboard" className="demo-link">Open dashboard →</a>
    </div>
  );
}
