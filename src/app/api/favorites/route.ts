import { auth } from "@/auth";
import { listFavorites } from "@/lib/favorites-db";
import { isObjectIdString } from "@/lib/object-id";

export async function GET(request: Request) {
  const session = await auth();
  const headers = { "Cache-Control": "private, no-store" };
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const cursor = params.get("beforeId");
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if ((cursor !== null && !isObjectIdString(cursor)) || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      (rawLimit !== null && rawLimit !== String(limit))) {
    return Response.json({ error: "페이지 조건을 확인해 주세요." }, { status: 400, headers });
  }
  return Response.json(await listFavorites(session.user.id, cursor, limit), { headers });
}
