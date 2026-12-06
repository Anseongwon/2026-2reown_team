import { auth } from "@/auth";
import { isObjectIdString } from "@/lib/object-id";
import { countFavorites, setFavorite } from "@/lib/favorites-db";
import { consumeBudget } from "@/lib/request-limits";

export async function PUT(request: Request, context: { params: Promise<{ productId: string }> }) {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const { productId } = await context.params;
  if (!isObjectIdString(productId)) return Response.json({ error: "상품 ID를 확인해 주세요." }, { status: 400 });
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return Response.json({ error: "JSON이 필요합니다." }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  if (!body || Object.keys(body).length !== 1 || !Object.hasOwn(body, "favorited") || typeof body.favorited !== "boolean") {
    return Response.json({ error: "찜 상태를 확인해 주세요." }, { status: 400 });
  }
  if (!(await consumeBudget("favorites", session.user.id, 60, 60)).allowed) {
    return Response.json({ error: "찜 요청이 너무 많습니다." }, { status: 429 });
  }
  const result = await setFavorite(session.user.id, productId, body.favorited);
  if (result !== "ok") return Response.json({ error: "찜할 수 없는 상품입니다." }, { status: result === "missing" ? 404 : 409 });
  return Response.json({ productId, favorited: body.favorited, favoriteCount: await countFavorites(productId) });
}
