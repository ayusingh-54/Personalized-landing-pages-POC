import { createStore } from "../store";
import { DEFAULT_WEIGHTS } from "./scoring";
import { buildAgentSeed } from "./seed";
import type { AgentDB, WeightKey } from "./types";

const store = createStore<AgentDB>({ key: "lead-pilot:agent", lock: "lead-pilot:agent:lock", file: "agent.json", seed: buildAgentSeed });

/**
 * Brings a saved workspace in line with the current signal types: weights for signal
 * types that no longer exist are dropped (and new ones get their default), and stored
 * signals of a removed type are discarded.
 */
function normalise(db: AgentDB): AgentDB {
  const keys = Object.keys(DEFAULT_WEIGHTS) as WeightKey[];
  const saved = db.settings.weights ?? {};
  db.settings.weights = Object.fromEntries(keys.map((k) => [k, Number.isFinite(saved[k]) ? saved[k] : DEFAULT_WEIGHTS[k]])) as Record<WeightKey, number>;
  db.signals = db.signals.filter((s) => s.type in DEFAULT_WEIGHTS);
  return db;
}

export const readAgent = async () => normalise(await store.read());
export const mutateAgent = <R>(fn: (db: AgentDB) => R | Promise<R>) => store.mutate((db) => fn(normalise(db)));

const MAX_SIGNALS = 6000;
const MAX_AUDIT = 300;

/** Appends to the audit log (kept short so the document stays small). */
export function audit(db: AgentDB, action: string, detail: string) {
  db.audit.unshift({ at: new Date().toISOString(), action, detail });
  if (db.audit.length > MAX_AUDIT) db.audit.length = MAX_AUDIT;
}

/** Retention: keeps the newest signals only. */
export function trimSignals(db: AgentDB) {
  if (db.signals.length <= MAX_SIGNALS) return;
  db.signals.sort((a, b) => b.at.localeCompare(a.at));
  db.signals.length = MAX_SIGNALS;
}
