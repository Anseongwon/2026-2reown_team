import "server-only";

import { ObjectId } from "mongodb";
import { connectToDatabase } from "./dbconnect";
import { isObjectIdString } from "./object-id";

type Profile = { name: string; email: string; region?: string | null; status?: string | null };
const projection = { name: 1, email: 1, region: 1 };
const toProfile = (user: Profile & { _id: ObjectId }) => ({
  id: user._id.toHexString(), name: user.name, email: user.email, region: user.region ?? null,
});
const active = { status: { $in: [null, "", "active"] } };

export async function getProfile(id: string) {
  if (!isObjectIdString(id)) return null;
  const { db } = await connectToDatabase();
  const user = await db.collection<Profile>("users").findOne({ _id: new ObjectId(id), ...active }, { projection });
  return user ? toProfile(user) : null;
}

export async function listProfileRegions() {
  const { db } = await connectToDatabase();
  return (await db.collection("products").aggregate<{ _id: string }>([
    { $match: { location: { $type: "string", $ne: "" } } },
    { $group: { _id: "$location" } },
    { $sort: { _id: 1 } },
    { $limit: 200 },
  ]).toArray()).map(({ _id }) => _id);
}

export async function updateProfile(id: string, changes: { name?: string; region?: string | null }) {
  if (!isObjectIdString(id)) return { error: "missing" } as const;
  const { db } = await connectToDatabase();
  const users = db.collection<Profile>("users");
  const filter = { _id: new ObjectId(id), ...active };
  if (typeof changes.region === "string") {
    const existing = await users.findOne({ ...filter, region: changes.region }, { projection: { _id: 1 } });
    if (!existing && !await db.collection("products").findOne({ location: changes.region }, { projection: { _id: 1 } })) {
      return { error: "region" } as const;
    }
  }
  const user = await users.findOneAndUpdate(filter, { $set: changes }, { returnDocument: "after", projection });
  return user ? { profile: toProfile(user) } : { error: "missing" } as const;
}
