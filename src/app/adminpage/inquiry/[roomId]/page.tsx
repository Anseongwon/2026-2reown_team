import Link from "next/link";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/auth";
import { getAdminInquiryMessages } from "@/lib/chat-db";
import InquiryConversation from "./InquiryConversation";

type PageProps = {
  params: Promise<{ roomId: string }>;
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminInquiryDetailPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          문의 내용을 불러오는 중...
        </main>
      }
    >
      <AdminInquiryDetailContent params={params} />
    </Suspense>
  );
}

async function AdminInquiryDetailContent({ params }: PageProps) {
  const { roomId } = await params;
  const session = await auth();

  if (!session?.user.id || session.user.role !== "admin") {
    redirect("/");
  }

  const inquiry = await getAdminInquiryMessages(roomId);
  if (!inquiry) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap gap-4">
          <Link
            className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
            href="/adminpage/inquiry"
          >
            문의 목록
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
        <h1 className="mt-2 break-words text-3xl font-extrabold tracking-tight">
          {inquiry.room.subject}
        </h1>
        <p className="mt-3 text-sm text-[#738071]">
          참여자:{" "}
          {inquiry.room.participants
            .map((participant) => participant.name)
            .join(", ")}
        </p>

        <InquiryConversation
          initialMessages={inquiry.messages.map((message) => ({
            ...message,
            time: formatDate(message.createdAt),
          }))}
          roomId={inquiry.room.id}
          userId={session.user.id}
        />
      </div>
    </main>
  );
}
