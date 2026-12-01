import { auth } from "@/auth";
import { confirmProductTrade } from "@/lib/chat-db";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

const errorResponses = {
  "invalid-room": { status: 400, message: "대화방 정보를 확인해 주세요." },
  "room-not-found": { status: 404, message: "대화방을 찾을 수 없습니다." },
  "not-product-chat": {
    status: 409,
    message: "상품 문의 대화방에서만 거래를 확인할 수 있습니다.",
  },
  "product-not-found": { status: 404, message: "상품을 찾을 수 없습니다." },
  "seller-not-in-room": {
    status: 409,
    message: "상품 판매자와 대화 참여자가 일치하지 않습니다.",
  },
  "product-already-traded": {
    status: 409,
    message: "이 상품은 다른 대화방에서 이미 거래가 완료되었습니다.",
  },
} as const;

export async function POST(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user.id) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { roomId } = await context.params;
  const result = await confirmProductTrade(roomId, session.user.id);
  if ("error" in result) {
    const response = errorResponses[result.error];
    return Response.json(
      { error: response.message },
      {
        status: response.status,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }

  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
