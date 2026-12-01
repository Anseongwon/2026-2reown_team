import { auth } from "@/auth";
import { deleteAdminReview } from "@/lib/reviews-db";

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
      return Response.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    const result = await deleteAdminReview(id);
    if ("error" in result) {
      const status = result.error === "invalid-id" ? 400 : 404;
      return Response.json(
        {
          error:
            result.error === "invalid-id"
              ? "후기 정보를 확인해 주세요."
              : "후기를 찾을 수 없거나 이미 삭제되었습니다.",
        },
        { status },
      );
    }

    return Response.json({ message: "후기를 삭제했습니다." });
  } catch (error) {
    console.error("Failed to delete review as admin", error);
    return Response.json({ error: "후기 삭제에 실패했습니다." }, { status: 500 });
  }
}
