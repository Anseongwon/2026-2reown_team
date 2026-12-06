import Link from "next/link";
import { Suspense } from "react";
import { listAdminChatRooms } from "@/lib/chat-db";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminChatPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          채팅 내역을 불러오는 중...
        </main>
      }
    >
      <AdminChatContent />
    </Suspense>
  );
}

async function AdminChatContent() {
  const rooms = await listAdminChatRooms();

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap gap-4">
          <Link
            className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
            href="/adminpage"
          >
            관리자 페이지
          </Link>
        </div>
        <p className="mt-8 text-xs font-bold tracking-[0.18em] text-[#7da17d]">
          REOWN ADMIN
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              채팅 내역
            </h1>
            <p className="mt-2 text-sm text-[#738071]">
              사용자 간 채팅 기록입니다. 관리자 문의 목록과 별도로 관리합니다.
            </p>
          </div>
          <p className="text-sm font-semibold text-[#738071]">
            전체 {rooms.length}건
          </p>
        </div>

        {rooms.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            확인할 채팅 내역이 없습니다.
          </p>
        ) : (
          <ul className="mt-6 grid gap-4">
            {rooms.map((room) => (
              <li key={room.id}>
                <Link
                  className="block rounded-2xl border border-[#e7ece5] bg-white p-5 transition hover:border-[#cbdcc7] hover:shadow-sm sm:p-6"
                  href={`/adminpage/chat/${encodeURIComponent(room.id)}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#edf3e9] px-3 py-1 text-[11px] font-bold text-[#3c7653]">
                          {room.category}
                        </span>
                        <h2 className="break-words font-bold">
                          {room.subject}
                        </h2>
                      </div>
                      <p className="mt-2 text-sm text-[#738071]">
                        참여자:{" "}
                        {room.participants
                          .map((participant) => participant.name)
                          .join(", ")}
                      </p>
                    </div>
                    <time
                      className="shrink-0 text-xs text-[#8a9387]"
                      dateTime={room.updatedAt.toISOString()}
                    >
                      {formatDate(room.updatedAt)}
                    </time>
                  </div>
                  <p className="mt-4 truncate rounded-lg bg-[#f8faf7] px-4 py-3 text-sm text-[#647064]">
                    {room.lastMessage}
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
