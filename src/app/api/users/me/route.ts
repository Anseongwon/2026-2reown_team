import { auth } from "@/auth";
import { getProfile, listProfileRegions, updateProfile } from "@/lib/profile-db";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers });
  const profile = await getProfile(session.user.id);
  if (!profile) return Response.json({ error: "계정을 찾을 수 없습니다." }, { status: 404, headers });
  return Response.json({ profile, regions: await listProfileRegions() }, { headers });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user.id) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers });
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return Response.json({ error: "JSON이 필요합니다." }, { status: 415, headers });
  }
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const invalid = () => Response.json({ error: "이름 또는 지역을 확인해 주세요." }, { status: 400, headers });
  if (!body || typeof body !== "object" || Array.isArray(body)) return invalid();
  const fields = Object.keys(body);
  if (!fields.length || fields.some((key) => key !== "name" && key !== "region")) return invalid();
  const changes: { name?: string; region?: string | null } = {};
  if (Object.hasOwn(body, "name")) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60 || /[\u0000-\u001f]/.test(body.name)) return invalid();
    changes.name = body.name.trim();
  }
  if (Object.hasOwn(body, "region")) {
    if (body.region !== null && (typeof body.region !== "string" || !body.region.trim() || body.region.trim().length > 80 || /[\u0000-\u001f]/.test(body.region))) return invalid();
    changes.region = body.region === null ? null : body.region.trim();
  }
  const result = await updateProfile(session.user.id, changes);
  if ("error" in result) {
    return Response.json({ error: result.error === "region" ? "등록된 거래 지역을 선택해 주세요." : "계정을 찾을 수 없습니다." }, { status: 404, headers });
  }
  return Response.json(result, { headers });
}
