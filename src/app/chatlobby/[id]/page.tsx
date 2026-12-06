import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import ChatConversationClient from "./ChatConversationClient";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default function ChatConversationPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f8f9f6] px-5 text-sm text-[#738071]">
          <p role="status">대화를 불러오는 중이에요...</p>
        </main>
      }
    >
      <AuthenticatedChatConversation params={params} />
    </Suspense>
  );
}

async function AuthenticatedChatConversation({ params }: PageProps) {
  const { id } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    redirect(
      `/login?callbackUrl=${encodeURIComponent(`/chatlobby/${id}`)}`,
    );
  }

  return (
    <ChatConversationClient
      key={id}
      roomId={id}
      userId={session.user.id}
      userName={session.user.name?.trim() || "reown 이웃"}
    />
  );
}
