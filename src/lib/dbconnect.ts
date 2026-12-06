import "server-only";

import { MongoClient, type Db } from "mongodb";

type MongoGlobal = typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

const globalWithMongo = globalThis as MongoGlobal;

let productionConnection: Promise<MongoClient> | undefined;

function getClient() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set. Add it to your .env file.");
  if (process.env.NODE_ENV === "development") {
    return globalWithMongo._mongoClientPromise ??= new MongoClient(uri).connect().catch((error) => {
      globalWithMongo._mongoClientPromise = undefined;
      throw error;
    });
  }
  return productionConnection ??= new MongoClient(uri).connect().catch((error) => {
    productionConnection = undefined;
    throw error;
  });
}

export async function connectToDatabase(): Promise<{
  client: MongoClient;
  db: Db;
}> {
  const client = await getClient();
  const databaseName = process.env.MONGODB_DB;
  const db = databaseName ? client.db(databaseName) : client.db();

  return { client, db };
}
