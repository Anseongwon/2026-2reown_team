import { auth } from "@/auth";
import { isChatText, readChatJson } from "@/lib/chat-input";
import { consumeBudget } from "@/lib/request-limits";
import {
  getUserAdminInquiryThread,
  sendChatMessage,
  startAdminInquiryRoom,
} from "@/lib/chat-db";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  const session = await auth();
  if (!session?.user.id) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const thread = await getUserAdminInquiryThread(session.user.id);
  return Response.json(
    { thread },
    { headers: { "Cache-Control": "private, no-store" } },
  );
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
    payload = await readChatJson(request);
  } catch (error) {
    return Response.json(
      { error: "문의 내용을 확인해 주세요." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  if (!isRecord(payload) || typeof payload.content !== "string") {
    return Response.json(
      { error: "문의 내용을 입력해 주세요." },
      { status: 400 },
    );
  }

  const content = payload.content.trim();
  if (!isChatText(content)) {
    return Response.json(
      { error: "문의 내용은 1자 이상 1,000자 이하로 입력해 주세요." },
      { status: 400 },
    );
  }

  const budget = await consumeBudget("chat-send", session.user.id, 30, 60);
  if (!budget.allowed) {
    return Response.json({ error: "전송 요청이 너무 많습니다." }, { status: 429, headers: { "Retry-After": String(budget.retryAfter) } });
  }
  const result = await startAdminInquiryRoom({
    currentUserId: session.user.id,
    currentUserName: session.user.name?.trim() || "reown 이웃",
  });
  if ("error" in result) {
    const isAdminMissing = result.error === "admin-not-found";
    return Response.json(
      {
        error: isAdminMissing
          ? "문의 가능한 관리자 계정을 찾을 수 없습니다."
          : "본인 계정으로는 관리자 문의를 시작할 수 없습니다.",
      },
      { status: isAdminMissing ? 503 : 409 },
    );
  }

  const message = await sendChatMessage({
    roomId: result.room.id,
    currentUserId: session.user.id,
    content,
  });
  if (!message) {
    return Response.json(
      { error: "문의 대화방을 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  const thread = await getUserAdminInquiryThread(session.user.id);
  return Response.json(
    { thread },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
