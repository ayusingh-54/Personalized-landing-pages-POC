import { createStore } from "../store";
import { buildAgentSeed } from "./seed";
import type { AgentDB } from "./types";

const store = createStore<AgentDB>({ key: "lead-pilot:agent", lock: "lead-pilot:agent:lock", file: "agent.json", seed: buildAgentSeed });

export const readAgent = store.read;
export const mutateAgent = store.mutate;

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
