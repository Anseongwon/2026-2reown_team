import { NextResponse } from "next/server";
import { incrementProductViews } from "@/lib/products-db";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const views = await incrementProductViews(id);

    if (views === null) {
      return NextResponse.json(
        { message: "상품을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { views },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to record product view", error);
    return NextResponse.json(
      { message: "상품 조회수를 기록하지 못했습니다." },
      { status: 500 },
    );
  }
}
