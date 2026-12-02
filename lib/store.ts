import { promises as fs } from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { buildSeed } from "./seed";
import type { DB } from "./types";

// Two backends behind one API:
// - Redis (Upstash, free tier on Vercel) when its env vars are set, so separate
//   function instances share state. Each store is one JSON value, and writes are
//   serialised with a short-lived lock.
// - A local JSON file otherwise (single-process `npm run dev`).

const redisUrl = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
export const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

export const storageKind = redis ? "redis" : "file";

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function withLock<T>(r: Redis, lock: string, work: () => Promise<T>): Promise<T> {
  const token = Math.random().toString(36).slice(2);
  const deadline = Date.now() + 10_000;
  while (!(await r.set(lock, token, { nx: true, px: 8_000 }))) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for the data lock");
    await sleep(40 + Math.random() * 60);
  }
  try {
    return await work();
  } finally {
    // release only if we still hold it
    await r.eval('if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end', [lock], [token]);
  }
}

type Cache = { db?: unknown; queue?: Promise<unknown> };
const caches = ((globalThis as unknown as { __stores?: Record<string, Cache> }).__stores ??= {});

/** A JSON document store with serialised read-modify-write. */
export function createStore<T>(opts: { key: string; lock: string; file: string; seed: () => T }) {
  const file = path.join(process.cwd(), "data", opts.file);
  const cache = (caches[opts.key] ??= {});

  async function filePersist(db: T) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.rename(tmp, file);
  }
  async function fileLoad(): Promise<T> {
    if (cache.db) return cache.db as T;
    try {
      cache.db = JSON.parse(await fs.readFile(file, "utf8")) as T;
    } catch {
      cache.db = opts.seed();
      await filePersist(cache.db as T);
    }
    return cache.db as T;
  }
  async function redisLoad(r: Redis): Promise<T> {
    const db = await r.get<T>(opts.key);
    if (db) return db;
    const seed = opts.seed();
    await r.set(opts.key, seed, { nx: true });
    return (await r.get<T>(opts.key)) ?? seed;
  }

  async function read(): Promise<T> {
    if (redis) return redisLoad(redis);
    await (cache.queue ?? Promise.resolve());
    return structuredClone(await fileLoad());
  }

  function mutate<R>(fn: (db: T) => R | Promise<R>): Promise<R> {
    if (redis) {
      const r = redis;
      return withLock(r, opts.lock, async () => {
        const db = await redisLoad(r);
        const result = await fn(db);
        await r.set(opts.key, db);
        return result;
      });
    }
    const run = (cache.queue ?? Promise.resolve()).then(async () => {
      const db = await fileLoad();
      const result = await fn(db);
      await filePersist(db);
      return result;
    });
    cache.queue = run.catch(() => undefined);
    return run;
  }

  return { read, mutate };
}

// ---------- the landing-page demo store ----------
const main = createStore<DB>({ key: "lead-pilot:db", lock: "lead-pilot:lock", file: "db.json", seed: () => buildSeed() });

export const readDB = main.read;
/** Serialised read-modify-write. */
export const mutate = main.mutate;

export async function resetDB() {
  return mutate((db) => {
    delete db.buyerRun;
    // pages made for the Buyer Intent Agent belong to the agent workspace: keep them
    const agentCompanies = db.companies.filter((c) => c.source === "agent");
    const agentPages = db.pages.filter((p) => p.companyId.startsWith("agent-"));
    Object.assign(db, buildSeed());
    db.companies.push(...agentCompanies);
    db.pages.push(...agentPages);
  });
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
