import "server-only";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { MongoServerError } from "mongodb";
import { connectToDatabase } from "./dbconnect";

type RequestBudget = { _id: string; count: number; expiresAt: Date };
let indexReady: Promise<unknown> | undefined;

// Set this only to a header the deployment proxy overwrites for every request.
export function trustedClientIp(request: Request): string | null {
  const header = process.env.AUTH_CLIENT_IP_HEADER?.trim();
  if (!header) return null;
  const value = request.headers.get(header)?.trim();
  return value && isIP(value) ? value : null;
}

export async function consumeBudget(scope: string, key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const expiresAt = new Date((Math.floor(now / windowMs) + 1) * windowMs);
  const digest = createHash("sha256").update(key).digest("hex");
  const { db } = await connectToDatabase();
  const budgets = db.collection<RequestBudget>("request_budgets");
  indexReady ??= budgets.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
    indexReady = undefined;
    throw error;
  });
  await indexReady;
  const _id = `${scope}:${expiresAt.getTime()}:${digest}`;
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt } };
  let row;
  try {
    row = await budgets.findOneAndUpdate({ _id }, update, { upsert: true, returnDocument: "after" });
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    row = await budgets.findOneAndUpdate({ _id }, update, { returnDocument: "after" });
  }
  if (!row) throw new Error("Request budget could not be reserved");
  return { allowed: row.count <= limit, retryAfter: Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000)) };
}
