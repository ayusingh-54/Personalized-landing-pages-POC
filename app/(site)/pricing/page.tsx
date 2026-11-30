import { PRICING } from "@/lib/content";

export default function Pricing() {
  return (
    <section className="section">
      <p className="eyebrow">Pricing</p>
      <h1 className="page-title">Priced by invoice volume, not by seat</h1>
      <div className="pricing">
        {PRICING.map((p) => (
          <div key={p.name} className={`plan ${p.featured ? "plan-featured" : ""}`}>
            {p.featured && <span className="plan-badge">Most teams start here</span>}
            <h3>{p.name}</h3>
            <p className="plan-price">
              {p.price}
              <span>{p.period}</span>
            </p>
            <p className="plan-blurb">{p.blurb}</p>
            <ul>
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <span className={`btn ${p.featured ? "" : "btn-ghost"}`}>Talk to sales</span>
          </div>
        ))}
      </div>
    </section>
  );
}
