import Link from "next/link";
import { DemoBar } from "@/components/DemoBar";
import { FernMark } from "@/components/FernMark";
import { Tracker } from "@/components/Tracker";
import { readAgent } from "@/lib/agent/store";
import { BRAND } from "@/lib/content";

// Rendered per request so the snippet always carries the current site key.
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const siteKey = (await readAgent()).settings.siteKey;
  return (
    <div className="site">
      {/* Buyer Intent Agent tracking snippet, installed the same way a customer would */}
      <script async src="/t.js" data-site={siteKey} />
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
        <span>A hiring platform for talent acquisition teams.</span>
      </footer>
    </div>
  );
}
