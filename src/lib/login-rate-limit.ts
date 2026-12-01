import "server-only";

import { createHash } from "node:crypto";
import { MongoServerError } from "mongodb";
import { connectToDatabase } from "./dbconnect";

type LoginAttemptDocument = {
  _id: string;
  failures: number;
  lockedUntil?: Date;
  updatedAt: Date;
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;
const RETENTION_SECONDS = 86_400;

let indexReady: Promise<void> | undefined;

function getKey(email: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  return normalizedEmail
    ? createHash("sha256").update(normalizedEmail).digest("hex")
    : "";
}

async function getCollection() {
  const { db } = await connectToDatabase();
  const collection =
    db.collection<LoginAttemptDocument>("login_attempts");

  if (!indexReady) {
    indexReady = collection
      .createIndex(
        { updatedAt: 1 },
        { expireAfterSeconds: RETENTION_SECONDS },
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        indexReady = undefined;
        throw error;
      });
  }

  await indexReady;
  return collection;
}

export async function getLoginLockout(email: string, now = new Date()) {
  const key = getKey(email);
  if (!key) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const collection = await getCollection();
  const attempt = await collection.findOne(
    { _id: key },
    { projection: { lockedUntil: 1 } },
  );
  const lockedUntil = attempt?.lockedUntil;

  if (lockedUntil && lockedUntil.getTime() > now.getTime()) {
    return {
      blocked: true,
      retryAfterSeconds: Math.ceil(
        (lockedUntil.getTime() - now.getTime()) / 1000,
      ),
    };
  }

  return { blocked: false, retryAfterSeconds: 0 };
}

export async function recordFailedLogin(email: string, now = new Date()) {
  const key = getKey(email);
  if (!key) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const collection = await getCollection();
  const nextLockUntil = new Date(now.getTime() + LOCKOUT_MS);
  const lockIsActive = { $gt: ["$lockedUntil", now] };
  const lockExpired = {
    $and: [
      { $ne: [{ $ifNull: ["$lockedUntil", null] }, null] },
      { $lte: ["$lockedUntil", now] },
    ],
  };
  const currentFailures = {
    $cond: [lockExpired, 0, { $ifNull: ["$failures", 0] }],
  };
  const nextFailures = { $add: [currentFailures, 1] };
  const shouldLock = { $gte: [nextFailures, MAX_FAILED_ATTEMPTS] };
  const updatePipeline = [
    {
      $set: {
        failures: {
          $cond: [
            lockIsActive,
            { $ifNull: ["$failures", 0] },
            nextFailures,
          ],
        },
        lockedUntil: {
          $cond: [
            lockIsActive,
            "$lockedUntil",
            { $cond: [shouldLock, nextLockUntil, "$$REMOVE"] },
          ],
        },
        updatedAt: now,
      },
    },
  ];

  try {
    await collection.updateOne({ _id: key }, updatePipeline, { upsert: true });
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) {
      throw error;
    }

    await collection.updateOne({ _id: key }, updatePipeline);
  }

  return getLoginLockout(email, now);
}

export async function clearLoginFailures(email: string, now = new Date()) {
  const key = getKey(email);
  if (!key) {
    return true;
  }

  const collection = await getCollection();
  await collection.deleteOne({
    _id: key,
    $or: [
      { lockedUntil: { $exists: false } },
      { lockedUntil: { $lte: now } },
    ],
  });

  const attempt = await collection.findOne(
    { _id: key },
    { projection: { lockedUntil: 1 } },
  );
  return !attempt?.lockedUntil || attempt.lockedUntil.getTime() <= now.getTime();
}
