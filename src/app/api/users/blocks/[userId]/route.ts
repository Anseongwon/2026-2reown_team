import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/dbconnect";
import { isObjectIdString } from "@/lib/object-id";
import { blockKey, type UserBlock } from "@/lib/user-blocks";
import { consumeBudget } from "@/lib/request-limits";

async function updateBlock(context: { params: Promise<{ userId: string }> }, blocked: boolean) {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const { userId } = await context.params;
  const blockerId = session.user.id;
  if (!isObjectIdString(userId) || userId === blockerId) return Response.json({ error: "사용자 ID를 확인해 주세요." }, { status: 400 });
  if (!(await consumeBudget("blocks", blockerId, 30, 60)).allowed) {
    return Response.json({ error: "요청이 너무 많습니다." }, { status: 429 });
  }
  const { db } = await connectToDatabase();
  const blocks = db.collection<UserBlock>("user_blocks");
  const _id = blockKey(blockerId, userId);
  if (blocked) {
    if (!await db.collection("users").findOne({ _id: new ObjectId(userId) }, { projection: { _id: 1 } })) {
      return Response.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }
    await blocks.updateOne({ _id }, { $setOnInsert: { blockerId, blockedId: userId } }, { upsert: true });
  } else {
    await blocks.deleteOne({ _id });
  }
  return Response.json({ blocked });
}

type Context = { params: Promise<{ userId: string }> };
export const PUT = (_request: Request, context: Context) => updateBlock(context, true);
export const DELETE = (_request: Request, context: Context) => updateBlock(context, false);
