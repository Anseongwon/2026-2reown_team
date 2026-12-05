import Link from "next/link";
import { Suspense } from "react";
import { listAdminReviews } from "@/lib/reviews-db";
import ReviewAdminActions from "./ReviewAdminActions";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

export default function AdminReviewPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          후기 목록을 불러오는 중...
        </main>
      }
    >
      <AdminReviewContent />
    </Suspense>
  );
}

async function AdminReviewContent() {
  const reviews = await listAdminReviews();

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
          href="/adminpage"
        >
          관리자 페이지
        </Link>
        <p className="mt-8 text-xs font-bold tracking-[0.18em] text-[#7da17d]">
          REOWN ADMIN
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">후기 관리</h1>
            <p className="mt-2 text-sm text-[#738071]">
              부적절한 후기를 삭제할 수 있습니다. 삭제한 후기의 매너온도 반영은 취소됩니다.
            </p>
          </div>
          <p className="text-sm font-semibold text-[#738071]">
            최근 {reviews.length}건 (최대 300건)
          </p>
        </div>

        {reviews.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            등록된 후기가 없습니다.
          </p>
        ) : (
          <ul className="mt-6 grid gap-4">
            {reviews.map((review) => (
              <li
                className="rounded-2xl border border-[#e7ece5] bg-white p-5 sm:p-6"
                key={review.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">
                      {review.reviewerName} → {review.recipientName}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#a9792b]">
                      {review.rating}점 · 거래 상품 {review.productTitle}
                      {review.location ? ` · ${review.location}` : ""}
                    </p>
                  </div>
                  <time
                    className="text-xs text-[#8a9387]"
                    dateTime={review.createdAt}
                  >
                    {formatDate(review.createdAt)}
                  </time>
                </div>
                <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-[#f8faf7] p-4 text-sm leading-6 text-[#596653]">
                  {review.text}
                </p>
                <div className="mt-4 flex justify-end">
                  <ReviewAdminActions
                    recipientName={review.recipientName}
                    reviewId={review.id}
                    reviewerName={review.reviewerName}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
