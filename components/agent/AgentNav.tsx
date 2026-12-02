"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/agent", label: "Overview" },
  { href: "/agent/companies", label: "Companies" },
  { href: "/agent/people", label: "People" },
  { href: "/agent/signals", label: "Signals" },
  { href: "/agent/outreach", label: "Outreach" },
  { href: "/agent/pages", label: "Landing pages" },
  { href: "/agent/insights", label: "Insights" },
  { href: "/agent/install", label: "Install & integrations" },
  { href: "/agent/settings", label: "ICP & settings" },
];

export function AgentNav({ badges }: { badges: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="ag-nav">
      {ITEMS.map((i) => {
        const on = i.href === "/agent" ? path === "/agent" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={on ? "on" : ""}>
            <span>{i.label}</span>
            {badges[i.href] ? <b>{badges[i.href]}</b> : null}
          </Link>
        );
      })}
    </nav>
  );
}
