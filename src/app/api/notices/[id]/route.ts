import { NextResponse } from "next/server";
import { deleteNotice, updateNotice } from "@/lib/notices";
import { auth } from "@/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user.id) {
    return NextResponse.json(
      { message: "로그인이 필요합니다." },
      { status: 401 },
    );
  }
  if (session.user.role !== "admin") {
    return NextResponse.json(
      { message: "관리자만 공지사항을 수정할 수 있습니다." },
      { status: 403 },
    );
  }

  const body: unknown = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    !("category" in body) ||
    typeof body.category !== "string" ||
    !body.category.trim() ||
    !("title" in body) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    !("content" in body) ||
    typeof body.content !== "string" ||
    !body.content.trim()
  ) {
    return NextResponse.json(
      { message: "카테고리, 제목, 내용을 모두 입력해 주세요." },
      { status: 400 },
    );
  }

  try {
    const { id } = await context.params;
    const notice = await updateNotice(id, {
      category: body.category,
      title: body.title,
      content: body.content,
    });

    if (!notice) {
      return NextResponse.json(
        { message: "공지사항을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    return NextResponse.json({ notice });
  } catch (error) {
    console.error("Failed to update notice", error);
    return NextResponse.json(
      { message: "공지 수정에 실패했습니다." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth();
    if (!session?.user.id) {
      return NextResponse.json(
        { message: "로그인이 필요합니다." },
        { status: 401 },
      );
    }
    if (session.user.role !== "admin") {
      return NextResponse.json(
        { message: "관리자만 공지사항을 삭제할 수 있습니다." },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    const deleted = await deleteNotice(id);

    if (!deleted) {
      return NextResponse.json(
        { message: "공지사항을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete notice", error);
    return NextResponse.json(
      { message: "공지 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
