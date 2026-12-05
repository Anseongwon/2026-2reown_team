"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Review = {
  id: string;
  name: string;
  rating: number;
  date: string;
  location: string;
  product: string;
  text: string;
};

type MannerProfile = {
  temperature: number;
  reviewCount: number;
  averageRating: number | null;
};

type ReviewResponse = {
  name: string;
  profile: MannerProfile;
  received: Review[];
  written: Review[];
};

function Stars({ rating, size = "text-sm" }: { rating: number; size?: string }) {
  return (
    <span
      aria-label={`${rating}점`}
      className={`tracking-[0.08em] text-[#d6a84b] ${size}`}
    >
      {"★★★★★".split("").map((star, index) => (
        <span className={index >= rating ? "text-[#dfe4dc]" : ""} key={index}>
          {star}
        </span>
      ))}
    </span>
  );
}

function formatReviewDate(value: string): string {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

export default function ReviewPage() {
  const [activeTab, setActiveTab] = useState<"received" | "written">("received");
  const [activeFilter, setActiveFilter] = useState("전체");
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadReviews() {
      try {
        const response = await fetch("/api/reviews", { cache: "no-store" });
        const result = (await response.json()) as ReviewResponse & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(result.error ?? "후기를 불러오지 못했어요.");
        }
        if (active) {
          setData(result);
          setError("");
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "후기를 불러오지 못했어요.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadReviews();
    return () => {
      active = false;
    };
  }, []);

  const sourceReviews = useMemo(
    () => (activeTab === "received" ? data?.received ?? [] : data?.written ?? []),
    [activeTab, data],
  );
  const visibleReviews = useMemo(() => {
    if (activeFilter === "높은 평점") {
      return [...sourceReviews].sort((a, b) => b.rating - a.rating);
    }
    if (activeFilter === "최신순") {
      return [...sourceReviews].sort(
        (a, b) => b.date.localeCompare(a.date),
      );
    }
    return sourceReviews;
  }, [activeFilter, sourceReviews]);

  const ratingRows = [5, 4, 3, 2, 1].map((rating) => {
    const count = data?.received.filter((review) => review.rating === rating).length ?? 0;
    const total = data?.received.length ?? 0;
    return {
      rating,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });
  const initial = Array.from(data?.name || "이")[0] ?? "이";

  return (
    <div className="min-h-screen bg-[#f8f9f6] text-[#263229]">
      <header className="sticky top-0 z-20 border-b border-[#e9ede7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link
            aria-label="reown 홈"
            className="inline-flex items-center gap-2 text-xl font-extrabold tracking-tight"
            href="/"
          >
            <span className="grid size-8 place-items-center rounded-xl rounded-bl-sm bg-[#3c7653] text-lg italic text-white">
              r
            </span>
            reown
          </Link>
          <nav className="flex items-center gap-4 text-sm font-semibold text-[#647064]">
            <Link className="hidden transition hover:text-[#315d3d] sm:inline" href="/market">
              동네마켓
            </Link>
            <Link className="text-[#315d3d]" href="/review">
              거래 후기
            </Link>
            <Link
              className="inline-flex h-9 items-center rounded-lg border border-[#dce6da] px-3.5 text-xs font-bold text-[#3c7653] transition hover:bg-[#f0f5ee]"
              href="/mypage"
            >
              마이페이지
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <section className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#97a095]">
              NEIGHBORHOOD REVIEWS
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#26392b] sm:text-4xl">
              거래 후기
            </h1>
            <p className="mt-2 text-sm text-[#738071]">
              서로의 거래 경험을 나누고 더 믿음직한 이웃이 되어요.
            </p>
          </div>
          <Link
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#3c7653] px-5 text-sm font-bold text-white transition hover:bg-[#28583d]"
            href="/chatlobby"
          >
            채팅에서 후기 작성
          </Link>
        </section>

        {error ? (
          <div className="mb-5 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <p>{error}</p>
            {error.includes("로그인") ? (
              <Link className="mt-2 inline-block font-bold underline" href="/login?callbackUrl=%2Freview">
                로그인하기
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside>
            <div className="rounded-2xl border border-[#e7ece5] bg-white p-5 shadow-sm">
              <div className="text-center">
                <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-[#eff4ed] text-xl font-extrabold text-[#3c7653]">
                  {initial}
                </div>
                <h2 className="mt-3 font-bold">{data?.name || "내 프로필"}</h2>
                <p className="mt-1 text-xs text-[#929b90]">내 거래 후기</p>
              </div>
              <div className="mt-5 border-t border-[#edf0eb] pt-5 text-center">
                <p className="text-xs font-bold text-[#82947d]">매너온도</p>
                <p className="mt-1 text-4xl font-extrabold tracking-tight text-[#3c7653]">
                  {data?.profile.temperature.toFixed(1) ?? "36.5"}°C
                </p>
                <p className="mt-2 text-xs text-[#9aa198]">
                  받은 후기 {data?.profile.reviewCount ?? 0}개
                </p>
                <div className="mt-2">
                  {data?.profile.averageRating ? (
                    <Stars rating={Math.round(data.profile.averageRating)} />
                  ) : (
                    <span className="text-xs text-[#9aa198]">아직 받은 후기가 없어요</span>
                  )}
                </div>
              </div>
              <div className="mt-5 grid gap-2">
                {ratingRows.map((row) => (
                  <div
                    className="grid grid-cols-[32px_1fr_22px] items-center gap-2 text-[11px]"
                    key={row.rating}
                  >
                    <span className="text-[#7c8679]">{row.rating}점</span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#edf1eb]">
                      <div
                        className="h-full rounded-full bg-[#d6a84b]"
                        style={{ width: `${row.percent}%` }}
                      />
                    </div>
                    <span className="text-right text-[#a0a69d]">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <section className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e5eae2]">
              <div className="flex gap-6">
                <button
                  aria-selected={activeTab === "received"}
                  className={`border-b-2 pb-3 text-sm font-bold ${activeTab === "received" ? "border-[#3c7653] text-[#315d3d]" : "border-transparent text-[#929b90]"}`}
                  onClick={() => setActiveTab("received")}
                  role="tab"
                  type="button"
                >
                  받은 후기 <span className="ml-1 text-xs">{data?.received.length ?? 0}</span>
                </button>
                <button
                  aria-selected={activeTab === "written"}
                  className={`border-b-2 pb-3 text-sm font-bold ${activeTab === "written" ? "border-[#3c7653] text-[#315d3d]" : "border-transparent text-[#929b90]"}`}
                  onClick={() => setActiveTab("written")}
                  role="tab"
                  type="button"
                >
                  작성한 후기 <span className="ml-1 text-xs">{data?.written.length ?? 0}</span>
                </button>
              </div>
              <label className="mb-2 flex items-center gap-1 text-xs text-[#7d877a]">
                <span className="sr-only">후기 정렬</span>
                <select
                  className="rounded-md bg-transparent py-1 pr-1 outline-none"
                  onChange={(event) => setActiveFilter(event.target.value)}
                  value={activeFilter}
                >
                  <option>전체</option>
                  <option>최신순</option>
                  <option>높은 평점</option>
                </select>
              </label>
            </div>

            {loading ? (
              <p className="rounded-2xl border border-[#e7ece5] bg-white px-5 py-12 text-center text-sm text-[#8a9387]">
                후기를 불러오는 중이에요...
              </p>
            ) : visibleReviews.length ? (
              <div className="grid gap-3">
                {visibleReviews.map((review) => {
                  const avatar = Array.from(review.name)[0] ?? "이";
                  return (
                    <article
                      className="rounded-2xl border border-[#e7ece5] bg-white p-5 transition hover:border-[#d6e1d3] sm:p-6"
                      key={review.id}
                    >
                      <div className="flex items-start gap-3">
                        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-[#edf3e9] text-sm font-extrabold text-[#57765a]">
                          {avatar}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold">{review.name}</h3>
                              {review.location ? (
                                <span className="text-xs text-[#a0a69d]">
                                  {review.location}
                                </span>
                              ) : null}
                            </div>
                            <time className="text-xs text-[#a0a69d]">
                              {formatReviewDate(review.date)}
                            </time>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <Stars rating={review.rating} />
                            <span className="text-xs font-semibold text-[#d09b3f]">
                              {review.rating}.0
                            </span>
                          </div>
                          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#667164]">
                            {review.text}
                          </p>
                          <div className="mt-4 border-t border-[#f0f2ee] pt-3">
                            <span className="rounded-md bg-[#f4f6f2] px-2.5 py-1 text-[11px] font-semibold text-[#7b8678]">
                              거래 상품 · {review.product}
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dce4d9] bg-white px-6 text-center">
                <span aria-hidden="true" className="mb-3 text-4xl">♡</span>
                <strong className="text-sm">아직 표시할 후기가 없어요</strong>
                <p className="mt-2 text-xs text-[#939b91]">
                  거래가 끝나면 채팅방에서 서로의 후기를 남길 수 있어요.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="border-t border-[#e9ede7] bg-white px-5 py-6 text-xs text-[#9aa097] sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span className="font-extrabold text-[#263229]">reown</span>
          <span>가까운 이웃과 함께하는 지속 가능한 거래</span>
          <span>© 2026 reown. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}
