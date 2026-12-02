import { guessIndustry } from "./rules-writer";
import { logoFor } from "./seed";
import type { Company, Enrichment } from "./types";

// Company enrichment: logo plus what the company does, from the company's own homepage.
// Falls back to the cached profile (or a generic one) when the site can't be reached.

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

function meta(html: string, key: string): string | undefined {
  const re = new RegExp(
    `<meta[^>]+(?:name|property)=["']${key}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${key}["']`,
    "i",
  );
  const m = html.match(re);
  const v = m?.[1] ?? m?.[2];
  return v ? decode(v) : undefined;
}

function bestIcon(html: string, base: string): string | undefined {
  const links = [...html.matchAll(/<link[^>]+>/gi)].map((m) => m[0]);
  const candidates: { href: string; score: number }[] = [];
  for (const l of links) {
    const rel = l.match(/rel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "";
    const href = l.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || !rel.includes("icon")) continue;
    const size = Number(l.match(/sizes=["'](\d+)x\d+["']/i)?.[1] ?? 0);
    let score = size || 32;
    if (rel.includes("apple-touch-icon")) score = Math.max(score, 180);
    if (/\.svg(\?|$)/i.test(href)) score = Math.max(score, 150);
    if (/\.ico(\?|$)/i.test(href)) score = Math.min(score, 32);
    try {
      candidates.push({ href: new URL(href, base).toString(), score });
    } catch {}
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] && candidates[0].score >= 96 ? candidates[0].href : undefined;
}

function visibleText(html: string): string {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).slice(0, 1500);
}

async function iconLoads(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { "user-agent": "Mozilla/5.0 (compatible; LeadPagePilot/0.1)" } });
    const type = res.headers.get("content-type") ?? "";
    await res.body?.cancel();
    // Sites that send CORP same-origin/same-site block their icons from showing on other domains.
    const corp = (res.headers.get("cross-origin-resource-policy") ?? "").toLowerCase();
    return res.ok && type.startsWith("image/") && !corp.startsWith("same-");
  } catch {
    return false;
  }
}

async function fetchHomepage(domain: string): Promise<{ html: string; url: string } | null> {
  for (const url of [`https://${domain}`, `https://www.${domain}`]) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(7000),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; LeadPagePilot/0.1; company enrichment)",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en",
        },
      });
      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 600_000);
      if (html.length > 200) return { html, url: res.url || url };
    } catch {}
  }
  return null;
}

export async function enrichCompany(c: Company): Promise<Enrichment> {
  const now = new Date().toISOString();
  // ".example" domains are sample data: never fetch them, use the stored profile
  const home = c.domain.endsWith(".example") ? null : await fetchHomepage(c.domain);
  if (home) {
    const title = meta(home.html, "og:title") ?? decode(home.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const metaDescs = [meta(home.html, "description"), meta(home.html, "og:description")].filter((d): d is string => !!d);
    const longest = metaDescs.sort((a, b) => b.length - a.length)[0] ?? "";
    // Taglines like "Ship smarter" say little about what a company does; prefer the cached profile then.
    const description = longest.length >= 50 ? longest : "";
    const excerpt = visibleText(home.html);
    const icon = bestIcon(home.html, home.url);
    const usable = description.length > 20 || excerpt.length > 200;
    if (usable) {
      const desc = description || c.profile?.description || excerpt.slice(0, 200);
      return {
        name: c.name,
        domain: c.domain,
        logoUrl: icon && (await iconLoads(icon)) ? icon : logoFor(c.domain),
        description: desc,
        industry: c.profile?.industry ?? guessIndustry(`${title} ${desc} ${excerpt.slice(0, 600)}`),
        homepageTitle: title || undefined,
        homepageExcerpt: excerpt,
        source: "live",
        fetchedAt: now,
      };
    }
  }
  return {
    name: c.name,
    domain: c.domain,
    logoUrl: logoFor(c.domain),
    description: c.profile?.description ?? `${c.name} (${c.domain})`,
    industry: c.profile?.industry ?? "Other",
    source: "cache",
    fetchedAt: now,
  };
}
