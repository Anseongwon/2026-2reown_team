import Link from "next/link";
import { Suspense } from "react";
import { listAdminInquiryRooms } from "@/lib/chat-db";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminInquiryPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          문의 내역을 불러오는 중...
        </main>
      }
    >
      <AdminInquiryContent />
    </Suspense>
  );
}

async function AdminInquiryContent() {
  const inquiries = await listAdminInquiryRooms();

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
          <h1 className="text-3xl font-extrabold tracking-tight">문의 관리</h1>
          <p className="text-sm font-semibold text-[#738071]">
            전체 {inquiries.length}건
          </p>
        </div>

        {inquiries.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            접수된 문의가 없습니다.
          </p>
        ) : (
          <ul className="mt-6 grid gap-4">
            {inquiries.map((inquiry) => (
              <li key={inquiry.id}>
                <Link
                  className="block rounded-2xl border border-[#e7ece5] bg-white p-5 transition hover:border-[#cbdcc7] hover:shadow-sm sm:p-6"
                  href={`/adminpage/inquiry/${encodeURIComponent(inquiry.id)}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#edf3e9] px-3 py-1 text-[11px] font-bold text-[#3c7653]">
                          관리자 문의
                        </span>
                        <h2 className="break-words font-bold">
                          {inquiry.subject}
                        </h2>
                      </div>
                      <p className="mt-2 text-sm text-[#738071]">
                        참여자:{" "}
                        {inquiry.participants
                          .map((participant) => participant.name)
                          .join(", ")}
                      </p>
                    </div>
                    <time
                      className="shrink-0 text-xs text-[#8a9387]"
                      dateTime={inquiry.updatedAt.toISOString()}
                    >
                      {formatDate(inquiry.updatedAt)}
                    </time>
                  </div>
                  <p className="mt-4 truncate rounded-lg bg-[#f8faf7] px-4 py-3 text-sm text-[#647064]">
                    {inquiry.lastMessage}
                  </p>
                  <span className="mt-3 inline-block text-xs font-bold text-[#3c7653]">
                    대화 내역 보기 →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}