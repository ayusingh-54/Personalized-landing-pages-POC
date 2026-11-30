import Link from "next/link";
import { DemoBar } from "@/components/DemoBar";
import { FernMark } from "@/components/FernMark";
import { Tracker } from "@/components/Tracker";
import { BRAND } from "@/lib/content";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <DemoBar />
      <Tracker />
      <header className="site-nav">
        <Link href="/" className="brand">
          <FernMark /> {BRAND.name}
        </Link>
        <nav>
          <Link href="/case-studies">Case studies</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/pricing" className="btn btn-small">Book a demo</Link>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="site-footer">
        <span>© {BRAND.name}. A fictional company made for this demo.</span>
        <span>Accounts payable automation for finance teams.</span>
      </footer>
    </div>
  );
}
