import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getAdminChatMessages } from "@/lib/chat-db";

type PageProps = {
  params: Promise<{ id: string }>;
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminChatDetailPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          대화 내역을 불러오는 중...
        </main>
      }
    >
      <AdminChatDetailContent params={params} />
    </Suspense>
  );
}

async function AdminChatDetailContent({ params }: PageProps) {
  const { id } = await params;
  const chat = await getAdminChatMessages(id);

  if (!chat) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap gap-4">
          <Link
            className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
            href="/adminpage/chat"
          >
            채팅 내역
          </Link>
          <Link
            className="text-sm font-semibold text-[#3c7653] transition hover:text-[#28583d]"
            href="/adminpage"
          >
            관리자 페이지
          </Link>
        </div>
        <p className="mt-8 text-xs font-bold tracking-[0.18em] text-[#7da17d]">
          REOWN ADMIN
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="break-words text-3xl font-extrabold tracking-tight">
            {chat.room.subject}
          </h1>
          <span className="rounded-full bg-[#edf3e9] px-3 py-1 text-xs font-bold text-[#3c7653]">
            {chat.room.category}
          </span>
        </div>
        <p className="mt-3 text-sm text-[#738071]">
          참여자:{" "}
          {chat.room.participants
            .map((participant) => participant.name)
            .join(", ")}
        </p>

        {chat.messages.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            아직 대화 내용이 없습니다.
          </p>
        ) : (
          <ol className="mt-6 grid gap-3">
            {chat.messages.map((message) => (
              <li
                className="rounded-2xl border border-[#e7ece5] bg-white p-5"
                key={message.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{message.senderName}</p>
                  <time
                    className="text-xs text-[#8a9387]"
                    dateTime={message.createdAt.toISOString()}
                  >
                    {formatDate(message.createdAt)}
                  </time>
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#596653]">
                  {message.content}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}