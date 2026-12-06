import { auth } from "@/auth";
import { listChatMessages, markChatMessagesRead, sendChatMessage } from "@/lib/chat-db";
import { consumeBudget } from "@/lib/request-limits";
import { isObjectIdString } from "@/lib/object-id";
import { isChatText, readChatJson } from "@/lib/chat-input";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user.id) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { roomId } = await context.params;
  const query = new URL(request.url).searchParams;
  const beforeId = query.get("beforeId");
  const rawLimit = query.get("limit");
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (!isObjectIdString(roomId) || (beforeId !== null && !isObjectIdString(beforeId)) ||
      !Number.isInteger(limit) || limit < 1 || limit > 50 || (rawLimit !== null && rawLimit !== String(limit))) {
    return Response.json({ error: "대화방 또는 페이지 조건을 확인해 주세요." }, { status: 400 });
  }
  const result = await listChatMessages(roomId, session.user.id, beforeId, limit);
  if (!result) {
    return Response.json(
      { error: "대화방을 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  return Response.json(
    result,
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request, context: RouteContext) {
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
      { error: "메시지 내용을 확인해 주세요." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  if (!isRecord(payload) || Object.keys(payload).length !== 1 || !isChatText(payload.content)) {
    return Response.json(
      { error: "메시지는 1자 이상 1,000자 이하로 입력해 주세요." },
      { status: 400 },
    );
  }

  const { roomId } = await context.params;
  if (!isObjectIdString(roomId)) return Response.json({ error: "대화방 ID를 확인해 주세요." }, { status: 400 });
  const budget = await consumeBudget("chat-send", session.user.id, 30, 60);
  if (!budget.allowed) {
    return Response.json({ error: "전송 요청이 너무 많습니다." }, { status: 429, headers: { "Retry-After": String(budget.retryAfter) } });
  }
  const message = await sendChatMessage({
    roomId,
    currentUserId: session.user.id,
    content: payload.content,
  });

  if (!message) {
    return Response.json(
      { error: "대화방을 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  return Response.json(
    { message },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return Response.json({ error: "JSON이 필요합니다." }, { status: 415 });
  }
  const { roomId } = await context.params;
  const payload = await readChatJson(request).catch(() => null);
  if (!isObjectIdString(roomId) || !isRecord(payload) || Object.keys(payload).length !== 1 || !isObjectIdString(payload.throughId)) {
    return Response.json({ error: "읽음 대상 메시지를 확인해 주세요." }, { status: 400 });
  }
  if (!(await consumeBudget("chat-read", session.user.id, 120, 60)).allowed) {
    return Response.json({ error: "읽음 요청이 너무 많습니다." }, { status: 429 });
  }
  const receipt = await markChatMessagesRead(roomId, session.user.id, payload.throughId);
  if (!receipt) return Response.json({ error: "메시지 상태를 바꿀 수 없습니다." }, { status: 404 });
  return Response.json({ receipt }, { headers: { "Cache-Control": "private, no-store" } });
}
