"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ReviewAdminActions({
  reviewId,
  reviewerName,
  recipientName,
}: {
  reviewId: string;
  reviewerName: string;
  recipientName: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    if (
      deleting ||
      !window.confirm(
        `${reviewerName}님이 ${recipientName}님에게 작성한 후기를 삭제할까요? 삭제 후 매너온도가 다시 계산됩니다.`,
      )
    ) {
      return;
    }

    setDeleting(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/reviews/${encodeURIComponent(reviewId)}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "후기를 삭제하지 못했습니다.");
      }

      router.refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "후기를 삭제하지 못했습니다.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="shrink-0">
      <button
        className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={deleting}
        onClick={() => void handleDelete()}
        type="button"
      >
        {deleting ? "삭제 중..." : "후기 삭제"}
      </button>
      {error ? (
        <p
          aria-live="polite"
          className="mt-2 max-w-48 text-xs text-rose-700"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
