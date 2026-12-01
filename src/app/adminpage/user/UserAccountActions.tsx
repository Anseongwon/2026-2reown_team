"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState } from "react";
import type { AccountStatus } from "@/lib/auth-users";

type UserAccountActionsProps = {
  userId: string;
  userName: string;
  status: AccountStatus;
};

export default function UserAccountActions({
  userId,
  userName,
  status,
}: UserAccountActionsProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const [pendingAction, setPendingAction] = useState("");
  const [error, setError] = useState("");
  const isCurrentUser = session?.user.id === userId;

  async function performAction(action: "suspend" | "activate" | "delete") {
    if (pendingAction || isCurrentUser) {
      return;
    }

    if (
      action === "suspend" &&
      !window.confirm(`${userName} 계정을 정지할까요? 기존 로그인도 차단됩니다.`)
    ) {
      return;
    }
    if (
      action === "delete" &&
      !window.confirm(
        `${userName} 계정을 탈퇴 처리할까요? 로그인은 차단되고 신고·채팅 기록은 보존됩니다.`,
      )
    ) {
      return;
    }

    setPendingAction(action);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/users/${encodeURIComponent(userId)}`,
        action === "delete"
          ? { method: "DELETE" }
          : {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action }),
            },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "계정 상태를 변경하지 못했습니다.");
      }

      router.refresh();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "계정 상태를 변경하지 못했습니다.",
      );
    } finally {
      setPendingAction("");
    }
  }

  if (status === "deleted") {
    return <span className="text-xs text-[#8a9387]">탈퇴 처리됨</span>;
  }

  if (isCurrentUser) {
    return <span className="text-xs text-[#8a9387]">내 계정은 보호됩니다</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "suspended" ? (
        <button
          className="rounded-lg border border-[#dce6da] px-3 py-2 text-xs font-bold text-[#3c7653] transition hover:bg-[#f5f8f3] disabled:opacity-50"
          disabled={Boolean(pendingAction)}
          onClick={() => void performAction("activate")}
          type="button"
        >
          {pendingAction === "activate" ? "처리 중..." : "정지 해제"}
        </button>
      ) : (
        <button
          className="rounded-lg border border-amber-200 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
          disabled={Boolean(pendingAction)}
          onClick={() => void performAction("suspend")}
          type="button"
        >
          {pendingAction === "suspend" ? "처리 중..." : "계정 정지"}
        </button>
      )}
      <button
        className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
        disabled={Boolean(pendingAction)}
        onClick={() => void performAction("delete")}
        type="button"
      >
        {pendingAction === "delete" ? "처리 중..." : "계정 삭제"}
      </button>
      {error ? (
        <p aria-live="polite" className="basis-full text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
