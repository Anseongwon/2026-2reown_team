import "server-only";

import { MongoServerError, ObjectId } from "mongodb";
import { connectToDatabase } from "./dbconnect";

export type AccountStatus = "active" | "suspended" | "deleted";

type UserDocument = {
  name: string;
  email: string;
  passwordHash: string;
  role?: "user" | "admin";
  status?: string;
  suspendedAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "user" | "admin";
  accountStatus: AccountStatus;
};

export function normalizeAccountStatus(status?: string): AccountStatus {
  if (!status || status === "active") {
    return "active";
  }
  if (status === "suspended" || status === "deleted") {
    return status;
  }
  return "deleted";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function findAuthUserByEmail(
  email: string,
): Promise<AuthUser | null> {
  const { db } = await connectToDatabase();
  const user = await db
    .collection<UserDocument>("users")
    .findOne({ email: normalizeEmail(email) });

  if (!user) {
    return null;
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    passwordHash: user.passwordHash ?? "",
    role: user.role === "admin" ? "admin" : "user",
    accountStatus: normalizeAccountStatus(user.status),
  };
}

export async function findAuthUserAccessById(
  id: string,
): Promise<{ role: "user" | "admin"; accountStatus: AccountStatus } | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const { db } = await connectToDatabase();
  const user = await db.collection<UserDocument>("users").findOne(
    { _id: new ObjectId(id) },
    { projection: { role: 1, status: 1 } },
  );

  if (!user) {
    return null;
  }

  return {
    role: user.role === "admin" ? "admin" : "user",
    accountStatus: normalizeAccountStatus(user.status),
  };
}

export async function createAuthUser(input: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<boolean> {
  const { db } = await connectToDatabase();
  const users = db.collection<UserDocument>("users");
  await users.createIndex({ email: 1 }, { unique: true, name: "email_unique" });

  try {
    await users.insertOne({
      name: input.name,
      email: normalizeEmail(input.email),
      passwordHash: input.passwordHash,
      role: "user",
      status: "active",
      createdAt: new Date(),
    });
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return false;
    }
    throw error;
  }
}
