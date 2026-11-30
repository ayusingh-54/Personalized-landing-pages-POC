import { promises as fs } from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { buildSeed } from "./seed";
import type { DB } from "./types";

// Two backends behind one API:
// - Redis (Upstash) when its env vars are set, e.g. on Vercel, where separate
//   function instances must share state. The whole DB is one JSON value, and
//   writes are serialised with a short-lived lock.
// - A local JSON file otherwise (single-process `npm run dev`).

const redisUrl = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

const KEY = "lead-pilot:db";
const LOCK = "lead-pilot:lock";
const FILE = path.join(process.cwd(), "data", "db.json");

export const storageKind = redis ? "redis" : "file";

// ---------- file backend ----------
type G = { __db?: DB; __queue?: Promise<unknown> };
const g = globalThis as unknown as G;

async function fileLoad(): Promise<DB> {
  if (g.__db) return g.__db;
  try {
    g.__db = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    g.__db = buildSeed();
    await filePersist(g.__db);
  }
  return g.__db;
}

async function filePersist(db: DB) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, FILE);
}

// ---------- redis backend ----------
async function redisLoad(r: Redis): Promise<DB> {
  const db = await r.get<DB>(KEY);
  if (db) return db;
  const seed = buildSeed();
  await r.set(KEY, seed, { nx: true });
  return (await r.get<DB>(KEY)) ?? seed;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function withLock<T>(r: Redis, work: () => Promise<T>): Promise<T> {
  const token = Math.random().toString(36).slice(2);
  const deadline = Date.now() + 10_000;
  while (!(await r.set(LOCK, token, { nx: true, px: 8_000 }))) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for the data lock");
    await sleep(40 + Math.random() * 60);
  }
  try {
    return await work();
  } finally {
    // release only if we still hold it
    await r.eval('if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end', [LOCK], [token]);
  }
}

// ---------- public API ----------
export async function readDB(): Promise<DB> {
  if (redis) return redisLoad(redis);
  await (g.__queue ?? Promise.resolve());
  return structuredClone(await fileLoad());
}

/** Serialised read-modify-write. */
export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  if (redis) {
    const r = redis;
    return withLock(r, async () => {
      const db = await redisLoad(r);
      const result = await fn(db);
      await r.set(KEY, db);
      return result;
    });
  }
  const run = (g.__queue ?? Promise.resolve()).then(async () => {
    const db = await fileLoad();
    const result = await fn(db);
    await filePersist(db);
    return result;
  });
  g.__queue = run.catch(() => undefined);
  return run;
}

export async function resetDB() {
  return mutate((db) => {
    Object.assign(db, buildSeed());
  });
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
