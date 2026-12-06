"use client";

import { CHAT_MAX_CHARACTERS, countChatCharacters, isChatText, limitChatDraft } from "@/lib/chat-input";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  time: string;
};

type InquiryThread = {
  room: {
    id: string;
    peerName: string;
    subject: string;
    category: "문의";
    lastMessage: string;
    time: string;
    unreadCount: number;
  };
  messages: ChatMessage[];
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function InquiryClient({ userId }: { userId: string }) {
  const [thread, setThread] = useState<InquiryThread | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadThread = useCallback(async () => {
    try {
      const response = await fetch("/api/inquiry", { cache: "no-store" });
      const data = (await response.json()) as {
        error?: string;
        thread?: InquiryThread | null;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "문의 내역을 불러오지 못했어요.");
      }

      setThread(data.thread ?? null);
      setError("");
    } catch (loadError) {
      setError(
        getErrorMessage(loadError, "문의 내역을 불러오지 못했어요."),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoadId = window.setTimeout(() => void loadThread(), 0);
    const intervalId = window.setInterval(() => void loadThread(), 5000);
    return () => {
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, [loadThread]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSending(true);

    try {
      const response = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const data = (await response.json()) as {
        error?: string;
        thread?: InquiryThread | null;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "문의를 보내지 못했어요.");
      }

      setThread(data.thread ?? null);
      setDraft("");
    } catch (submitError) {
      setError(getErrorMessage(submitError, "문의를 보내지 못했어요."));
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <Link
          className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
          href="/"
        >
          ← 홈으로
        </Link>
        <p className="mt-8 text-xs font-bold tracking-[0.18em] text-[#7da17d]">
          REOWN SUPPORT
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
          관리자에게 문의하기
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#738071]">
          상품 판매자에게 보내는 문의가 아닙니다. 서비스 이용에 관한 내용을
          관리자에게 남겨 주세요.
        </p>

        <section
          aria-label="관리자 문의 대화 내역"
          className="mt-7 rounded-2xl border border-[#e7ece5] bg-white p-5 sm:p-7"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#edf0eb] pb-4">
            <div>
              <h2 className="font-bold">관리자 문의 내역</h2>
              <p className="mt-1 text-xs text-[#8a9387]">
                관리자와 주고받은 문의가 이곳에 표시됩니다.
              </p>
            </div>
            {thread && (
              <span className="shrink-0 rounded-full bg-[#edf3e9] px-3 py-1 text-xs font-bold text-[#3c7653]">
                관리자 문의
              </span>
            )}
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-[#738071]">
              문의 내역을 불러오는 중...
            </p>
          ) : !thread ? (
            <p className="py-8 text-center text-sm text-[#8a9387]">
              아직 관리자에게 보낸 문의가 없습니다.
            </p>
          ) : thread.messages.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#8a9387]">
              아직 대화 내용이 없습니다.
            </p>
          ) : (
            <ol className="max-h-[28rem] space-y-3 overflow-y-auto py-5">
              {thread.messages.map((message) => {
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
                        {isMine ? "나" : message.senderName || "관리자"}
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
              htmlFor="inquiry-content"
            >
              문의 내용
            </label>
            <textarea
              className="min-h-32 w-full resize-y rounded-xl border border-[#dfe6dc] bg-[#fcfdfb] p-4 text-sm outline-none transition placeholder:text-[#a0a89e] focus:border-[#7da17d] focus:ring-2 focus:ring-[#7da17d]/15"
              id="inquiry-content"
              maxLength={CHAT_MAX_CHARACTERS * 2}
              onChange={(event) => setDraft(limitChatDraft(event.target.value))}
              placeholder="관리자에게 전달할 내용을 입력해 주세요."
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
                {sending ? "전송 중..." : "관리자에게 문의 보내기"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
