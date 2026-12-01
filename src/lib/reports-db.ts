import "server-only";

import { ObjectId } from "mongodb";
import { connection } from "next/server";
import { connectToDatabase } from "./dbconnect";

export type ReportTargetType = "product" | "user" | "post";
export type ReportReason =
  | "fraud"
  | "prohibited"
  | "harassment"
  | "privacy"
  | "other";

type ReportDocument = {
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  targetType: ReportTargetType;
  reason: ReportReason;
  target: string;
  details: string;
  status: string;
  createdAt: Date;
};

export type ReportRecord = ReportDocument & { id: string };

function toReportRecord(
  report: ReportDocument & { _id: { toString(): string } },
): ReportRecord {
  const { _id, ...fields } = report;
  return { ...fields, id: _id.toString() };
}

export async function createReport(
  report: Omit<ReportDocument, "status" | "createdAt">,
): Promise<ReportRecord> {
  const { db } = await connectToDatabase();
  const reports = db.collection<ReportDocument>("reports");
  await reports.createIndex({ createdAt: -1 }, { name: "created_at_desc" });

  const document: ReportDocument = {
    ...report,
    status: "open",
    createdAt: new Date(),
  };
  const result = await reports.insertOne(document);
  return toReportRecord({ ...document, _id: result.insertedId });
}

export async function listReports(): Promise<ReportRecord[]> {
  await connection();
  const { db } = await connectToDatabase();
  const reports = db.collection<ReportDocument>("reports");
  await reports.createIndex({ createdAt: -1 }, { name: "created_at_desc" });

  const documents = await reports.find().sort({ createdAt: -1, _id: -1 }).toArray();
  return documents.map(toReportRecord);
}

export async function getReportById(id: string): Promise<ReportRecord | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  await connection();
  const { db } = await connectToDatabase();
  const report = await db
    .collection<ReportDocument>("reports")
    .findOne({ _id: new ObjectId(id) });

  return report ? toReportRecord(report) : null;
}
