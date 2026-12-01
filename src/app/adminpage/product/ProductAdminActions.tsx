"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ProductAdminActionsProps = {
  productId: string;
  productTitle: string;
};

export default function ProductAdminActions({
  productId,
  productTitle,
}: ProductAdminActionsProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    if (
      isDeleting ||
      !window.confirm(
        `"${productTitle}" 상품을 영구 삭제할까요? 이 작업은 되돌릴 수 없습니다.`,
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "상품을 삭제하지 못했습니다.");
      }

      router.refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "상품을 삭제하지 못했습니다.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="shrink-0">
      <button
        className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isDeleting}
        onClick={() => void handleDelete()}
        type="button"
      >
        {isDeleting ? "삭제 중..." : "상품 삭제"}
      </button>
      {error ? (
        <p aria-live="polite" className="mt-2 max-w-48 text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
