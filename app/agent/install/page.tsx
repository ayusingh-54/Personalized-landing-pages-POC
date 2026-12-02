import { Act } from "@/components/agent/Act";
import { CopyButton, TestIdentify } from "@/components/agent/Forms";
import { readAgent } from "@/lib/agent/store";
import { env } from "@/lib/agent/view";

function Status({ on, label }: { on: boolean | "pending"; label?: string }) {
  return <span className={`ag-tag ${on === true ? "ok" : on === "pending" ? "warn" : ""}`}>{label ?? (on === true ? "Working" : on === "pending" ? "Pending" : "Not configured")}</span>;
}

export default async function InstallPage() {
  const db = await readAgent();
  const e = env(db);
  const snippet = `<script async src="${e.baseUrl}/t.js" data-site="${db.settings.siteKey}"></script>`;
  const genericExample = JSON.stringify({ anonymous_id: "(bia_vid from the snippet, optional)", company: { domain: "acme.com", name: "Acme", industry: "Manufacturing", employees: 800, location: "North America" }, person: null, page_url: `${e.baseUrl}/pricing`, seen_at: new Date().toISOString(), confidence: 0.8 }, null, 2);

  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Install &amp; integrations</h1>
          <p>Add the tracking snippet to your website, connect a visitor identification provider, and see which integrations are live, pending or mocked.</p>
        </div>
      </div>

      <div className="ag-grid2">
        <div>
          <section className="ag-card">
            <h2>1. Tracking snippet</h2>
            <p className="small" style={{ marginBottom: 10 }}>Paste before <code>&lt;/head&gt;</code> on every page. It records page views (URL, title, referrer) with an anonymous id. No personal data, no fingerprinting.</p>
            <pre className="ag-code">{snippet}</pre>
            <div className="ag-row" style={{ marginTop: 10 }}>
              <CopyButton text={snippet} label="Copy snippet" />
              <Act action="rotate_site_key" confirm="Rotate the site key? Snippets with the old key stop sending data." variant="ghost">Rotate site key</Act>
            </div>
            <ul className="ag-bullets small" style={{ marginTop: 12 }}>
              <li><b>Google Tag Manager:</b> Tags → New → Custom HTML, paste the snippet, trigger: All Pages (or Initialization), publish.</li>
              <li><b>WordPress:</b> a header-scripts plugin, or your theme&apos;s header.php before &lt;/head&gt;.</li>
              <li><b>Webflow:</b> Site settings → Custom code → Head code.</li>
              <li><b>Shopify:</b> Online Store → Themes → Edit code → theme.liquid, before &lt;/head&gt;.</li>
              <li><b>Custom sites / React:</b> add it to the base HTML template. Single-page-app navigations are tracked too.</li>
            </ul>
            <p className="ag-note">The demo Fernway website already has this snippet installed. Open it, pick a company in &quot;Browsing as&quot;, and the mock provider identifies that company.</p>
          </section>

          <section className="ag-card">
            <h2>2. Visitor identification</h2>
            <p className="small" style={{ marginBottom: 10 }}>
              The snippet alone cannot tell you which company a visitor works for. A provider (RB2B, Dealfront/Leadfeeder and similar) does that from network data and sends it to the webhook below. Many visitors (mobile networks, home Wi-Fi, VPNs) can never be identified and stay anonymous.
            </p>
            <dl className="ag-kv small">
              <dt>RB2B webhook</dt>
              <dd><code>{e.baseUrl}/api/agent/webhooks/rb2b?token=YOUR_SECRET</code></dd>
              <dt>Generic webhook</dt>
              <dd><code>{e.baseUrl}/api/agent/webhooks/generic</code> with header <code>x-signature</code> = HMAC-SHA256(body, secret)</dd>
              <dt>Secret</dt>
              <dd>Set <code>VISITOR_ID_WEBHOOK_SECRET</code> in Vercel. {e.webhookSecret ? "Set." : "Not set: webhooks return 503."}</dd>
            </dl>
            <details style={{ marginTop: 10 }}>
              <summary className="small">Generic payload format</summary>
              <pre className="ag-code" style={{ marginTop: 8 }}>{genericExample}</pre>
            </details>
            <h3 style={{ marginTop: 16 }}>Test the identification path</h3>
            <p className="small muted" style={{ marginBottom: 8 }}>Sends a labelled test identification through the same code the webhook uses (no provider account needed).</p>
            <TestIdentify />
          </section>
        </div>

        <div>
          <section className="ag-card">
            <h2>Integrations</h2>
            <div className="ag-int"><b>Tracking snippet</b><Status on={true} /><p>Live on this deployment.</p></div>
            <div className="ag-int"><b>Mock visitor-ID provider</b><Status on={db.settings.identification.provider === "mock"} label={db.settings.identification.provider === "mock" ? "Demo mode" : "Off"} /><p>Identifies the company from the demo bar or a ?bia_company= link. For demos only.</p></div>
            <div className="ag-int"><b>RB2B / generic webhook</b><Status on={e.webhookSecret ? true : "pending"} label={e.webhookSecret ? "Ready (untested with a live provider)" : "Pending: needs secret + provider account"} /><p>Adapter, signature check and mapping are built; tested with signed sample payloads.</p></div>
            <div className="ag-int"><b>LinkedIn engagement</b><Status on={true} label="CSV import" /><p>LinkedIn&apos;s terms prohibit scraping, so no browser automation. Community Management API: pending LinkedIn app approval.</p></div>
            <div className="ag-int"><b>Instagram engagement</b><Status on={true} label="CSV import" /><p>Instagram Graph API (comments on your Business account): pending a Meta app.</p></div>
            <div className="ag-int"><b>Newsletter engagement</b><Status on={true} label="CSV import" /><p>Import your email platform&apos;s opens, clicks and replies.</p></div>
            <div className="ag-int"><b>Claude (research, outreach, pages)</b><Status on={e.ai} label={e.ai ? "Working" : "Rules fallback"} /><p>{e.ai ? e.model : "Set ANTHROPIC_API_KEY to use Claude."}</p></div>
            <div className="ag-int"><b>Slack digest</b><Status on={e.slack} /><p>SLACK_WEBHOOK_URL (incoming webhook).</p></div>
            <div className="ag-int"><b>Email digest</b><Status on={e.email ? true : "pending"} label={e.email ? "Configured" : "Pending: RESEND_API_KEY"} /><p>Resend free tier. Set the recipient in settings.</p></div>
            <div className="ag-int"><b>Daily cron</b><Status on={true} label={e.cronSecret ? "Scheduled, secured" : "Scheduled"} /><p>vercel.json runs /api/agent/cron daily. Set CRON_SECRET to lock it down.</p></div>
            <div className="ag-int"><b>Storage</b><Status on={true} label={e.storage === "redis" ? "Upstash Redis" : "Local file"} /><p>Single workspace. No login in this POC.</p></div>
          </section>

          <section className="ag-card">
            <h2>Demo data</h2>
            <p className="small" style={{ marginBottom: 10 }}>16 fictional companies, 26 people, and their website, LinkedIn and newsletter activity, plus a few past outcomes for the insights page. All marked Demo.</p>
            <div className="ag-row">
              <Act action="demo_add" confirm="Reload the demo data? Demo records are replaced; your live data is kept." variant="primary">Reload demo data</Act>
              <Act action="demo_remove" confirm="Remove all demo records? Live data is kept." variant="danger">Remove demo data</Act>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
