import { auth } from "@/auth";
import { deleteProductAsAdmin } from "@/lib/products-db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth();
    if (!session?.user.id) {
      return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (session.user.role !== "admin") {
      return Response.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }

    const { id } = await context.params;
    const deleted = await deleteProductAsAdmin(id);
    if (!deleted) {
      return Response.json(
        { error: "상품을 찾을 수 없거나 이미 삭제되었습니다." },
        { status: 404 },
      );
    }

    return Response.json({ message: "상품을 삭제했습니다." });
  } catch (error) {
    console.error("Failed to delete product as admin", error);
    return Response.json(
      { error: "상품 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
