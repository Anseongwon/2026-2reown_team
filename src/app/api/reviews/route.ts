import { auth } from "@/auth";
import { getMannerProfile, listUserReviews } from "@/lib/reviews-db";

export async function GET() {
  const session = await auth();
  if (!session?.user.id) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const [profile, reviews] = await Promise.all([
    getMannerProfile(session.user.id),
    listUserReviews(session.user.id),
  ]);
  return Response.json(
    {
      name: session.user.name?.trim() || "reown 이웃",
      profile,
      ...reviews,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
