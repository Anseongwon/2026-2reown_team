import "server-only";
import { MongoServerError, ObjectId } from "mongodb";
import { connectToDatabase } from "./dbconnect";
import { isBlocked } from "./user-blocks";

type Favorite = { _id: string; userId: string; productId: ObjectId };
let indexReady: Promise<unknown> | undefined;
let countIndexReady: Promise<unknown> | undefined;

export async function listFavorites(userId: string, beforeId: string | null, limit: number) {
  const { db } = await connectToDatabase();
  const favorites = db.collection<Favorite>("favorites");
  indexReady ??= favorites.createIndex({ userId: 1, productId: -1 }).catch((error) => {
    indexReady = undefined;
    throw error;
  });
  await indexReady;
  const rows = await favorites.aggregate<{ productId: ObjectId }>([
    { $match: { userId, ...(beforeId ? { productId: { $lt: new ObjectId(beforeId) } } : {}) } },
    { $sort: { productId: -1 } },
    { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
    { $unwind: "$product" },
    { $match: { "product.deletedAt": null, "product.sellerId": { $ne: userId } } },
    { $lookup: { from: "user_blocks", let: { key: { $concat: [userId, ":", "$product.sellerId"] } },
      pipeline: [{ $match: { $expr: { $eq: ["$_id", "$$key"] } } }], as: "block" } },
    { $match: { "block.0": { $exists: false } } },
    { $limit: limit + 1 },
    { $project: { _id: 0, productId: 1 } },
  ]).toArray();
  const ids = rows.slice(0, limit).map(({ productId }) => productId.toHexString());
  return { ids, nextCursor: rows.length > limit ? ids.at(-1) ?? null : null };
}

export async function setFavorite(userId: string, productId: string, favorited: boolean) {
  const { db } = await connectToDatabase();
  const favorites = db.collection<Favorite>("favorites");
  const _id = `${userId}:${productId}`;
  if (!favorited) {
    await favorites.deleteOne({ _id, userId });
    return "ok";
  }
  const objectId = new ObjectId(productId);
  const product = await db.collection<{ sellerId?: string; deletedAt?: Date | null }>("products").findOne(
    { _id: objectId, deletedAt: null }, { projection: { sellerId: 1 } },
  );
  if (!product) return "missing";
  if (product.sellerId === userId || (product.sellerId && await isBlocked(db, userId, product.sellerId, false))) return "unavailable";
  try {
    await favorites.updateOne({ _id }, { $setOnInsert: { userId, productId: objectId } }, { upsert: true });
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
  }
  return "ok";
}

export async function countFavorites(productId: string) {
  const favorites = await indexedFavoritesForCounts();
  return favorites.countDocuments({ productId: new ObjectId(productId) });
}

async function indexedFavoritesForCounts() {
  const { db } = await connectToDatabase();
  const favorites = db.collection<Favorite>("favorites");
  countIndexReady ??= favorites.createIndex({ productId: 1 }).catch((error) => {
    countIndexReady = undefined;
    throw error;
  });
  await countIndexReady;
  return favorites;
}

export async function countFavoritesByProduct(productIds: ObjectId[]) {
  const counts = new Map<string, number>();
  if (!productIds.length) return counts;
  const favorites = await indexedFavoritesForCounts();
  const rows = await favorites.aggregate<{ _id: ObjectId; count: number }>([
    { $match: { productId: { $in: productIds } } },
    { $group: { _id: "$productId", count: { $sum: 1 } } },
  ]).toArray();
  for (const row of rows) counts.set(row._id.toHexString(), row.count);
  return counts;
}
