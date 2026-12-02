"use client";
import { useEffect, useRef, useState } from "react";

const favicon = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;

/** Company logo with a fallback chain: enriched logo -> favicon service -> monogram. */
export function CompanyLogo({ src, name, domain, size = 36 }: { src?: string; name: string; domain?: string; size?: number }) {
  const sample = domain?.endsWith(".example"); // fictional sample companies get a monogram
  const chain = (sample ? [] : [src, domain ? favicon(domain) : undefined]).filter((s, i, a): s is string => !!s && a.indexOf(s) === i);
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLImageElement>(null);
  const current = chain[idx];

  // An image that failed before hydration never fires onError, so check on mount too.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setIdx((i) => i + 1);
  }, [idx]);

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span className="co-logo" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={ref} key={current} src={current} alt={`${name} logo`} onError={() => setIdx((i) => i + 1)} />
      ) : (
        <span aria-hidden>{initials}</span>
      )}
    </span>
  );
}
