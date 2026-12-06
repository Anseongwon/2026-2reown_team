"use client";

import { CHAT_MAX_CHARACTERS, countChatCharacters, isChatText, limitChatDraft } from "@/lib/chat-input";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  time: string;
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function InquiryConversation({
  roomId,
  userId,
  initialMessages,
}: {
  roomId: string;
  userId: string;
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const messagesUrl = `/api/chat/${encodeURIComponent(roomId)}/messages`;

  const loadMessages = useCallback(async () => {
    try {
      const response = await fetch(messagesUrl, { cache: "no-store" });
      const data = (await response.json()) as {
        error?: string;
        messages?: ChatMessage[];
      };
      if (!response.ok) {
        throw new Error(data.error ?? "대화 내용을 불러오지 못했어요.");
      }

      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setError("");
    } catch (loadError) {
      setError(getErrorMessage(loadError, "대화 내용을 불러오지 못했어요."));
    }
  }, [messagesUrl]);

  useEffect(() => {
    const initialLoadId = window.setTimeout(() => void loadMessages(), 0);
    const intervalId = window.setInterval(() => void loadMessages(), 5000);
    return () => {
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, [loadMessages]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSending(true);

    try {
      const response = await fetch(messagesUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const data = (await response.json()) as {
        error?: string;
        message?: ChatMessage;
      };
      const message = data.message;
      if (!response.ok || !message) {
        throw new Error(data.error ?? "답변을 보내지 못했어요.");
      }

      setMessages((current) =>
        current.some((currentMessage) => currentMessage.id === message.id)
          ? current
          : [...current, message],
      );
      setDraft("");
    } catch (submitError) {
      setError(getErrorMessage(submitError, "답변을 보내지 못했어요."));
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="문의 대화"
      className="mt-6 rounded-2xl border border-[#e7ece5] bg-white p-5 sm:p-7"
    >
      {messages.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#738071]">
          아직 대화 내용이 없습니다.
        </p>
      ) : (
        <ol className="max-h-[32rem] space-y-3 overflow-y-auto py-2">
          {messages.map((message) => {
            const isMine = message.senderId === userId;
            return (
              <li
                className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                key={message.id}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    isMine
                      ? "bg-[#3c7653] text-white"
                      : "bg-[#f1f4ef] text-[#344236]"
                  }`}
                >
                  <p className="mb-1 text-xs font-bold">
                    {isMine ? "관리자" : message.senderName}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">
                    {message.content}
                  </p>
                  <time
                    className={`mt-2 block text-right text-[11px] ${
                      isMine ? "text-white/75" : "text-[#899186]"
                    }`}
                  >
                    {message.time}
                  </time>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {error && (
        <p
          aria-live="polite"
          className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <form
        className="mt-4 border-t border-[#edf0eb] pt-4"
        onSubmit={handleSubmit}
      >
        <label
          className="mb-2 block text-sm font-semibold"
          htmlFor="admin-inquiry-reply"
        >
          답변 작성
        </label>
        <textarea
          className="min-h-28 w-full resize-y rounded-xl border border-[#dfe6dc] bg-[#fcfdfb] p-4 text-sm outline-none transition placeholder:text-[#a0a89e] focus:border-[#7da17d] focus:ring-2 focus:ring-[#7da17d]/15"
          id="admin-inquiry-reply"
          maxLength={CHAT_MAX_CHARACTERS * 2}
          onChange={(event) => setDraft(limitChatDraft(event.target.value))}
          placeholder="문의자에게 보낼 답변을 입력해 주세요."
          required
          value={draft}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#8a9387]">{countChatCharacters(draft)}/{CHAT_MAX_CHARACTERS.toLocaleString("ko-KR")}자</p>
          <button
            className="rounded-xl bg-[#315d3d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#274b31] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={sending || !isChatText(draft)}
            type="submit"
          >
            {sending ? "전송 중..." : "답변 보내기"}
          </button>
        </div>
      </form>
    </section>
  );
}
