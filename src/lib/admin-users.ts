import "server-only";

import { ObjectId } from "mongodb";
import { connection } from "next/server";
import { connectToDatabase } from "./dbconnect";
import {
  normalizeAccountStatus,
  type AccountStatus,
} from "./auth-users";

type UserDocument = {
  name: string;
  email: string;
  passwordHash?: string;
  role?: string;
  status?: string;
  createdAt?: Date;
  suspendedAt?: Date;
  deletedAt?: Date;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  status: AccountStatus;
  createdAt: Date | null;
};

export async function listAdminUsers(): Promise<AdminUser[]> {
  await connection();
  const { db } = await connectToDatabase();
  const users = await db
    .collection<UserDocument>("users")
    .find(
      {},
      {
        projection: {
          name: 1,
          email: 1,
          role: 1,
          status: 1,
          createdAt: 1,
        },
      },
    )
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  return users.map((user) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "user",
    status: normalizeAccountStatus(user.status),
    createdAt: user.createdAt instanceof Date ? user.createdAt : null,
  }));
}

export type AdminUserAction = "suspend" | "activate" | "delete";

export type AdminUserActionError =
  | "invalid-id"
  | "not-found"
  | "self-action"
  | "last-admin"
  | "already-deleted"
  | "invalid-transition";

export async function updateAdminUser(
  actorId: string,
  targetId: string,
  action: AdminUserAction,
): Promise<{ error: AdminUserActionError } | { success: true }> {
  if (!ObjectId.isValid(targetId)) {
    return { error: "invalid-id" };
  }

  if (actorId === targetId && action !== "activate") {
    return { error: "self-action" };
  }

  const { db } = await connectToDatabase();
  const users = db.collection<UserDocument>("users");
  const targetObjectId = new ObjectId(targetId);
  const target = await users.findOne(
    { _id: targetObjectId },
    { projection: { role: 1, status: 1 } },
  );

  if (!target) {
    return { error: "not-found" };
  }

  const currentStatus = normalizeAccountStatus(target.status);
  if (currentStatus === "deleted") {
    return { error: "already-deleted" };
  }

  if (action === "activate") {
    if (currentStatus !== "suspended") {
      return { error: "invalid-transition" };
    }

    const result = await users.updateOne(
      { _id: targetObjectId, status: "suspended" },
      {
        $set: { status: "active" },
        $unset: { suspendedAt: "" },
      },
    );
    return result.matchedCount === 1
      ? { success: true }
      : { error: "invalid-transition" };
  }

  if (target.role === "admin" && currentStatus === "active") {
    const activeAdminCount = await users.countDocuments({
      _id: { $ne: targetObjectId },
      role: "admin",
      $or: [{ status: "active" }, { status: { $exists: false } }],
    });
    if (activeAdminCount === 0) {
      return { error: "last-admin" };
    }
  }

  const activeStatusFilter = {
    $or: [{ status: "active" }, { status: { $exists: false } }],
  };
  const statusFilter =
    currentStatus === "active" ? activeStatusFilter : { status: "suspended" };

  const result =
    action === "suspend"
      ? await users.updateOne(
          { _id: targetObjectId, ...statusFilter },
          { $set: { status: "suspended", suspendedAt: new Date() } },
        )
      : await users.updateOne(
          { _id: targetObjectId, ...statusFilter },
          {
            $set: { status: "deleted", deletedAt: new Date() },
            $unset: { passwordHash: "" },
          },
        );

  return result.matchedCount === 1
    ? { success: true }
    : { error: "invalid-transition" };
}
