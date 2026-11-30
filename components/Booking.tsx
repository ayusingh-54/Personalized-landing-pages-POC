"use client";
import { useState } from "react";

export function Booking({ slug, slots, rep, company, existing }: { slug: string; slots: string[]; rep: string; company: string; existing?: string }) {
  const [slot, setSlot] = useState<string>();
  const [name, setName] = useState("");
  const [booked, setBooked] = useState<string | undefined>(existing);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!slot) return;
    setBusy(true);
    const res = await fetch("/api/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, slot, name }),
    });
    setBusy(false);
    if (res.ok) setBooked(slot);
  }

  if (booked)
    return (
      <div className="booking booked">
        <p className="booked-mark">✓</p>
        <h3>You're booked for {booked}</h3>
        <p>{rep} will send a calendar invite shortly. We'll come prepared with the stories above and questions about how {company} runs AP today.</p>
      </div>
    );

  return (
    <div className="booking">
      <p className="booking-label">Pick a time (20 minutes, video call)</p>
      <div className="slots">
        {slots.map((s) => (
          <button key={s} type="button" className={`slot ${slot === s ? "on" : ""}`} onClick={() => setSlot(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="booking-row">
        <input placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn" disabled={!slot || busy} onClick={confirm}>
          {busy ? "Booking…" : slot ? `Book ${slot}` : "Choose a time"}
        </button>
      </div>
    </div>
  );
}
