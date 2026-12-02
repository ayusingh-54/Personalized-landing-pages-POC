import { LABELS, scoreAll } from "./scoring";
import { POSITIVE, SIGNAL_TYPES, type AgentDB, type WeightKey } from "./types";

// Feedback analysis. Transparent statistics, not machine learning: for each signal, compare
// how often companies that showed it ended with a positive outcome versus those that did
// not, and suggest a weight change. Nothing changes until the owner applies a suggestion.

export interface SignalInsight {
  key: WeightKey;
  label: string;
  withN: number;
  withPositive: number;
  withoutN: number;
  withoutPositive: number;
  diff: number; // positive-rate difference, -1..1
  suggestion?: { from: number; to: number; reason: string };
}

const MIN_N = 2;

export function analyseOutcomes(db: AgentDB) {
  const scores = scoreAll(db);
  const decided = new Map<string, boolean>(); // company -> positive?
  for (const o of db.outreach) {
    if (!o.outcome) continue;
    decided.set(o.companyId, (decided.get(o.companyId) ?? false) || POSITIVE.includes(o.outcome));
  }
  const ids = [...decided.keys()].filter((id) => scores.has(id));
  const has = (id: string, key: WeightKey) => {
    const s = scores.get(id)!;
    return key in s.counts ? (s.counts as Record<string, number>)[key] > 0 : s.lines.some((l) => l.key === key);
  };
  const keys: WeightKey[] = [...SIGNAL_TYPES, "repeat_visit", "repeat_social", "multiple_people"];
  const insights: SignalInsight[] = keys.map((key) => {
    const w = ids.filter((id) => has(id, key));
    const wo = ids.filter((id) => !has(id, key));
    const withPositive = w.filter((id) => decided.get(id)).length;
    const withoutPositive = wo.filter((id) => decided.get(id)).length;
    const diff = w.length && wo.length ? withPositive / w.length - withoutPositive / wo.length : 0;
    const from = db.settings.weights[key];
    let suggestion: SignalInsight["suggestion"];
    if (w.length >= MIN_N && wo.length >= MIN_N) {
      if (diff >= 0.25) suggestion = { from, to: from + 5, reason: `${Math.round((withPositive / w.length) * 100)}% positive with this signal vs ${Math.round((withoutPositive / wo.length) * 100)}% without` };
      else if (diff <= -0.25 && from > 0) suggestion = { from, to: Math.max(0, from - 5), reason: `${Math.round((withPositive / w.length) * 100)}% positive with this signal vs ${Math.round((withoutPositive / wo.length) * 100)}% without` };
    }
    return { key, label: LABELS[key][1], withN: w.length, withPositive, withoutN: wo.length, withoutPositive, diff, suggestion };
  });
  const pos = ids.filter((id) => decided.get(id)).map((id) => scores.get(id)!.score);
  const neg = ids.filter((id) => !decided.get(id)).map((id) => scores.get(id)!.score);
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
  return {
    decided: ids.length,
    positives: pos.length,
    avgScorePositive: avg(pos),
    avgScoreNegative: avg(neg),
    insights: insights.filter((i) => i.withN > 0).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)),
  };
}
