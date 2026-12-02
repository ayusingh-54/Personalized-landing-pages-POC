import { Act } from "@/components/agent/Act";
import { fmtDateTime } from "@/components/agent/bits";
import { analyseOutcomes } from "@/lib/agent/insights";
import { LABELS } from "@/lib/agent/scoring";
import { readAgent } from "@/lib/agent/store";

export default async function InsightsPage() {
  const db = await readAgent();
  const a = analyseOutcomes(db);
  const pct = (x: number, n: number) => (n ? `${Math.round((x / n) * 100)}%` : "-");
  return (
    <>
      <div className="ag-head">
        <div>
          <h1>Insights</h1>
          <p>Which signals came before good outcomes. This is plain counting over the outcomes you recorded, not machine learning, and weights only change when you apply a suggestion.</p>
        </div>
      </div>
      <div className="ag-stats">
        <div className="ag-stat"><b>{a.decided}</b><span>Companies with an outcome</span></div>
        <div className="ag-stat"><b>{a.positives}</b><span>Positive (replied, meeting, converted)</span></div>
        <div className="ag-stat"><b>{a.avgScorePositive ?? "-"}</b><span>Avg intent: positive</span></div>
        <div className="ag-stat"><b>{a.avgScoreNegative ?? "-"}</b><span>Avg intent: no / negative</span></div>
      </div>
      {a.decided < 4 && <p className="ag-demo-banner">Only {a.decided} outcomes recorded: treat these numbers as anecdotes until you have more.</p>}
      <section className="ag-card ag-scroll" style={{ padding: 0 }}>
        <table className="ag-table">
          <thead>
            <tr>
              <th>Signal</th>
              <th className="num">Companies with it</th>
              <th className="num">Positive rate with</th>
              <th className="num">Positive rate without</th>
              <th className="num">Current weight</th>
              <th>Suggestion</th>
            </tr>
          </thead>
          <tbody>
            {a.insights.map((i) => (
              <tr key={i.key}>
                <td>{i.label}</td>
                <td className="num">{i.withN}</td>
                <td className="num">{pct(i.withPositive, i.withN)}</td>
                <td className="num">{pct(i.withoutPositive, i.withoutN)}</td>
                <td className="num">{db.settings.weights[i.key]}</td>
                <td>
                  {i.suggestion ? (
                    <span className="ag-row">
                      <span className="small">
                        {i.suggestion.from} → <b>{i.suggestion.to}</b>
                      </span>
                      <Act action="apply_weight" payload={{ key: i.key }} variant="link" confirm={`Change the weight for ${i.label} from ${i.suggestion.from} to ${i.suggestion.to}?`}>
                        Apply
                      </Act>
                    </span>
                  ) : (
                    <span className="muted small">No change (not enough evidence)</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="ag-card">
        <h2>Weight changes you applied</h2>
        <ul className="ag-list small">
          {db.weightHistory.map((w, k) => (
            <li key={k}>
              <span>
                {LABELS[w.key][1]}: {w.from} → {w.to} <span className="muted">({w.reason})</span>
              </span>
              <span className="muted">{fmtDateTime(w.at)}</span>
            </li>
          ))}
          {!db.weightHistory.length && <li className="muted">None yet.</li>}
        </ul>
      </section>
    </>
  );
}
