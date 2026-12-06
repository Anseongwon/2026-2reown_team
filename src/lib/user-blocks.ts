import "server-only";
import type { Db } from "mongodb";

export type UserBlock = { _id: string; blockerId: string; blockedId: string };
export const blockKey = (a: string, b: string) => `${a}:${b}`;

export async function isBlocked(db: Db, a: string, b: string, eitherDirection = true) {
  const keys = eitherDirection ? [blockKey(a, b), blockKey(b, a)] : [blockKey(a, b)];
  return Boolean(await db.collection<UserBlock>("user_blocks").findOne(
    { _id: { $in: keys } }, { projection: { _id: 1 } },
  ));
}
