import { auth } from "@/auth";
import {
  createReport,
  type ReportReason,
  type ReportTargetType,
} from "@/lib/reports-db";

const targetTypes: ReportTargetType[] = ["product", "user", "post"];
const reasons: ReportReason[] = [
  "fraud",
  "prohibited",
  "harassment",
  "privacy",
  "other",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<Value extends string>(
  value: unknown,
  options: Value[],
): value is Value {
  return typeof value === "string" && options.includes(value as Value);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user.id) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json(
      { error: "요청 형식이 올바르지 않습니다." },
      { status: 415 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "신고 정보를 확인해 주세요." },
      { status: 400 },
    );
  }

  if (
    !isRecord(payload) ||
    !isOneOf(payload.targetType, targetTypes) ||
    !isOneOf(payload.reason, reasons) ||
    typeof payload.target !== "string" ||
    typeof payload.details !== "string"
  ) {
    return Response.json(
      { error: "신고 정보를 확인해 주세요." },
      { status: 400 },
    );
  }

  const target = payload.target.trim();
  const details = payload.details.trim();
  if (!target || target.length > 200 || !details || details.length > 2000) {
    return Response.json(
      { error: "대상 정보는 1~200자, 상세 내용은 1~2,000자로 입력해 주세요." },
      { status: 400 },
    );
  }

  const report = await createReport({
    reporterId: session.user.id,
    reporterName: session.user.name?.trim() || "reown 이웃",
    reporterEmail: session.user.email ?? "",
    targetType: payload.targetType,
    reason: payload.reason,
    target,
    details,
  });

  return Response.json(
    { report: { id: report.id, status: report.status } },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
