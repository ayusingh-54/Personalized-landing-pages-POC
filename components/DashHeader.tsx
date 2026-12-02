"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/content";
import { FernMark } from "./FernMark";

export function DashHeader({ chips }: { chips?: React.ReactNode }) {
  const path = usePathname();
  const tabs = [
    { href: "/dashboard", label: "Website visitors" },
    { href: "/dashboard/buyers", label: "Buyer Finder" },
    { href: "/agent", label: "Buyer Intent Agent →" },
  ];
  return (
    <header className="dash-top">
      <div className="dash-brand">
        <FernMark size={24} />
        <span>{BRAND.name}</span>
        <nav className="dash-tabs">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} className={path === t.href ? "on" : ""}>
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="dash-chips">
        {chips}
        <Link href="/" className="chip chip-link" target="_blank">
          Website ↗
        </Link>
      </div>
    </header>
  );
}
