import { auth } from "@/auth";
import { submitTradeReview } from "@/lib/reviews-db";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "후기 내용을 확인해 주세요." },
      { status: 400 },
    );
  }

  if (
    !isRecord(payload) ||
    typeof payload.rating !== "number" ||
    !Number.isInteger(payload.rating) ||
    payload.rating < 1 ||
    payload.rating > 5 ||
    typeof payload.text !== "string"
  ) {
    return Response.json(
      { error: "별점과 후기 내용을 확인해 주세요." },
      { status: 400 },
    );
  }

  const text = payload.text.trim();
  if (!text || text.length > 1000) {
    return Response.json(
      { error: "후기는 1자 이상 1,000자 이하로 입력해 주세요." },
      { status: 400 },
    );
  }

  const { roomId } = await context.params;
  const result = await submitTradeReview({
    roomId,
    reviewerId: session.user.id,
    rating: payload.rating,
    text,
  });
  if ("error" in result) {
    const messages = {
      "invalid-room": "대화방 정보를 확인해 주세요.",
      "room-not-found": "대화방을 찾을 수 없습니다.",
      "trade-not-complete": "양쪽에서 거래 완료를 확인한 뒤 후기를 남겨주세요.",
      "already-reviewed": "이 거래에 대한 후기는 이미 작성했습니다.",
    } as const;
    const status =
      result.error === "invalid-room"
        ? 400
        : result.error === "room-not-found"
          ? 404
          : 409;
    return Response.json(
      { error: messages[result.error] },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return Response.json(result, {
    status: 201,
    headers: { "Cache-Control": "private, no-store" },
  });
}
