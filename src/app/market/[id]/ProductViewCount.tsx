"use client";

import { useEffect, useRef, useState } from "react";

type ProductViewCountProps = {
  productId: string;
  initialViews: number;
};

export default function ProductViewCount({
  productId,
  initialViews,
}: ProductViewCountProps) {
  const [views, setViews] = useState(initialViews);
  const [error, setError] = useState("");
  const trackedProductId = useRef<string | null>(null);

  useEffect(() => {
    if (trackedProductId.current === productId) {
      return;
    }
    trackedProductId.current = productId;

    async function recordView() {
      try {
        const response = await fetch(
          `/api/products/${encodeURIComponent(productId)}/view`,
          { method: "POST" },
        );
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
          views?: unknown;
        };

        if (
          !response.ok ||
          typeof data.views !== "number" ||
          !Number.isSafeInteger(data.views)
        ) {
          throw new Error(
            data.message || "상품 조회수를 기록하지 못했습니다.",
          );
        }

        setViews(data.views);
      } catch (cause) {
        console.error("Failed to record product view", cause);
        setError("조회수를 업데이트하지 못했습니다.");
      }
    }

    void recordView();
  }, [productId]);

  return (
    <span>
      조회 {views.toLocaleString("ko-KR")}회
      {error ? (
        <span className="ml-2 text-xs text-[#a15c42]" role="status">
          {error}
        </span>
      ) : null}
    </span>
  );
}
