import { auth } from "@/auth";
import {
  updateAdminUser,
  type AdminUserActionError,
} from "@/lib/admin-users";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function actionErrorResponse(error: AdminUserActionError) {
  const status =
    error === "not-found"
      ? 404
      : error === "invalid-id" || error === "self-action"
        ? 400
        : 409;
  const messages: Record<string, string> = {
    "invalid-id": "사용자 정보를 확인해 주세요.",
    "not-found": "사용자를 찾을 수 없습니다.",
    "self-action": "현재 로그인한 계정은 정지하거나 삭제할 수 없습니다.",
    "last-admin": "마지막 활성 관리자 계정은 정지하거나 삭제할 수 없습니다.",
    "already-deleted": "이미 탈퇴 처리된 계정입니다.",
    "invalid-transition": "현재 계정 상태에서는 요청한 작업을 할 수 없습니다.",
  };
  return Response.json(
    { error: messages[error] },
    { status },
  );
}

async function getAdminActor() {
  const session = await auth();
  if (!session?.user.id) {
    return {
      response: Response.json(
        { error: "로그인이 필요합니다." },
        { status: 401 },
      ),
    };
  }
  if (session.user.role !== "admin") {
    return {
      response: Response.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 },
      ),
    };
  }
  return { actorId: session.user.id };
}

export async function PATCH(request: Request, context: RouteContext) {
  const actor = await getAdminActor();
  if ("response" in actor) {
    return actor.response;
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json(
      { error: "요청 형식이 올바르지 않습니다." },
      { status: 415 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "요청 정보를 확인해 주세요." },
      { status: 400 },
    );
  }

  if (
    !isRecord(payload) ||
    (payload.action !== "suspend" && payload.action !== "activate")
  ) {
    return Response.json(
      { error: "지원하지 않는 계정 작업입니다." },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const result = await updateAdminUser(actor.actorId, id, payload.action);
  if ("error" in result) {
    return actionErrorResponse(result.error);
  }

  return Response.json({ message: "계정 상태를 변경했습니다." });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const actor = await getAdminActor();
  if ("response" in actor) {
    return actor.response;
  }

  const { id } = await context.params;
  const result = await updateAdminUser(actor.actorId, id, "delete");
  if ("error" in result) {
    return actionErrorResponse(result.error);
  }

  return Response.json({
    message: "계정을 탈퇴 처리했습니다. 관련 신고와 채팅 기록은 보존됩니다.",
  });
}
