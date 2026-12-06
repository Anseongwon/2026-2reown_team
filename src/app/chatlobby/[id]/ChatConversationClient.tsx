"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

type ChatCategory = "거래" | "동네" | "문의";

type ChatRoom = {
  id: string;
  peerName: string;
  subject: string;
  category: ChatCategory;
  lastMessage: string;
  time: string;
  unreadCount: number;
};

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

export default function ChatConversationClient({
  roomId,
  userId,
  userName,
}: {
  roomId: string;
  userId: string;
  userName: string;
}) {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [messagesError, setMessagesError] = useState("");
  const [search, setSearch] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeRoom = rooms.find((room) => room.id === roomId);
  const visibleRooms = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return rooms.filter(
      (room) =>
        !keyword ||
        `${room.peerName} ${room.subject} ${room.lastMessage} ${room.category}`
          .toLowerCase()
          .includes(keyword),
    );
  }, [rooms, search]);
  const latestMessageId = messages.at(-1)?.id;

  useEffect(() => {
    let active = true;
    let loading = false;

    async function loadRooms() {
      if (loading || !active) return;
      loading = true;
      try {
        const response = await fetch("/api/chat", { cache: "no-store" });
        const data = (await response.json()) as {
          error?: string;
          rooms?: ChatRoom[];
        };
        if (!response.ok) {
          throw new Error(data.error ?? "채팅 목록을 불러오지 못했어요.");
        }

        if (active) {
          setRooms(Array.isArray(data.rooms) ? data.rooms : []);
          setRoomsError("");
        }
      } catch (error) {
        if (active) {
          setRoomsError(
            getErrorMessage(error, "채팅 목록을 불러오지 못했어요."),
          );
        }
      } finally {
        loading = false;
        if (active) {
          setRoomsLoading(false);
        }
      }
    }

    void loadRooms();
    const stream = new EventSource("/api/chat/events");
    stream.onmessage = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as { roomId?: string };
        if (typeof payload.roomId !== "string") return;
        window.dispatchEvent(new CustomEvent("reown-chat-update", { detail: payload.roomId }));
        void loadRooms();
      } catch {
        // The regular refresh recovers missed updates.
      }
    };
    const intervalId = window.setInterval(() => void loadRooms(), 10000);

    return () => {
      active = false;
      stream.close();
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let loading = false;

    async function loadMessages() {
      if (loading || !active) return;
      loading = true;
      try {
        const response = await fetch(
          `/api/chat/${encodeURIComponent(roomId)}/messages`,
          { cache: "no-store" },
        );
        const data = (await response.json()) as {
          error?: string;
          messages?: ChatMessage[];
          room?: ChatRoom;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "대화 내용을 불러오지 못했어요.");
        }

        if (active) {
          const items = Array.isArray(data.messages) ? data.messages : [];
          setMessages(items);
          setMessagesError("");
          setRooms((current) =>
            current.map((room) =>
              room.id === roomId ? { ...room, ...data.room } : room,
            ),
          );
          const last = items.at(-1);
          if (last && data.room?.unreadCount) {
            const read = await fetch(`/api/chat/${encodeURIComponent(roomId)}/messages`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ throughId: last.id }),
            });
            if (active && read.ok) {
              const { receipt } = await read.json() as { receipt: { unread: number } };
              setRooms((current) => current.map((room) => room.id === roomId
                ? { ...room, unreadCount: receipt.unread }
                : room));
            }
          }
        }
      } catch (error) {
        if (active) {
          setMessagesError(
            getErrorMessage(error, "대화 내용을 불러오지 못했어요."),
          );
        }
      } finally {
        loading = false;
        if (active) {
          setMessagesLoading(false);
        }
      }
    }

    void loadMessages();
    const onChatUpdate = (event: Event) => {
      if ((event as CustomEvent<string>).detail === roomId) void loadMessages();
    };
    window.addEventListener("reown-chat-update", onChatUpdate);
    const intervalId = window.setInterval(() => void loadMessages(), 5000);

    return () => {
      active = false;
      window.removeEventListener("reown-chat-update", onChatUpdate);
      window.clearInterval(intervalId);
    };
  }, [roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [latestMessageId]);

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draftMessage.trim();
    if (!content || sendingMessage) {
      return;
    }

    setSendingMessage(true);
    setMessagesError("");

    try {
      const response = await fetch(
        `/api/chat/${encodeURIComponent(roomId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        },
      );
      const data = (await response.json()) as {
        error?: string;
        message?: ChatMessage;
      };
      if (!response.ok || !data.message) {
        throw new Error(data.error ?? "메시지를 보내지 못했어요.");
      }

      const message = data.message;
      setMessages((current) => current.some(({ id }) => id === message.id) ? current : [...current, message]);
      setRooms((current) =>
        current.map((room) =>
          room.id === roomId
            ? { ...room, lastMessage: message.content, time: "방금 전" }
            : room,
        ),
      );
      setDraftMessage("");
    } catch (error) {
      setMessagesError(getErrorMessage(error, "메시지를 보내지 못했어요."));
    } finally {
      setSendingMessage(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9f6] text-[#263229]">
      <header className="border-b border-[#e9ede7] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <Link
            aria-label="채팅 목록으로 돌아가기"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#536150] transition hover:text-[#315d3d]"
            href="/chatlobby"
          >
            <span aria-hidden="true" className="text-lg">
              ←
            </span>
            <span className="hidden sm:inline">채팅 목록</span>
          </Link>
          <Link
            aria-label="reown 홈"
            className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight"
            href="/"
          >
            <span className="grid size-8 place-items-center rounded-xl rounded-bl-sm bg-[#3c7653] text-lg italic text-white">
              r
            </span>
            reown 채팅
          </Link>
          <span className="w-16 truncate text-right text-xs font-semibold text-[#778174] sm:w-auto">
            {userName}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-8 sm:py-7">
        <section className="grid h-[calc(100vh-7rem)] min-h-[520px] overflow-hidden rounded-2xl border border-[#e7ece5] bg-white shadow-sm md:h-[calc(100vh-8.5rem)] md:min-h-[600px] md:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="hidden min-h-0 flex-col border-r border-[#edf0eb] md:flex">
            <div className="border-b border-[#edf0eb] p-4">
              <h1 className="text-xl font-extrabold">대화</h1>
              <label className="mt-4 flex h-10 items-center gap-2 rounded-lg border border-[#e6ebe4] bg-[#f8faf7] px-3 text-[#7b8579]">
                <span aria-hidden="true">⌕</span>
                <input
                  aria-label="대화 검색"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9aa198]"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="대화 검색"
                  type="search"
                  value={search}
                />
              </label>
            </div>

            {roomsError ? (
              <p
                aria-live="polite"
                className="m-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700"
                role="alert"
              >
                {roomsError}
              </p>
            ) : null}

            {roomsLoading && rooms.length === 0 ? (
              <p className="p-5 text-center text-sm text-[#939b91]">
                채팅 목록을 불러오는 중이에요...
              </p>
            ) : visibleRooms.length > 0 ? (
              <ul className="min-h-0 flex-1 divide-y divide-[#f0f2ee] overflow-y-auto">
                {visibleRooms.map((room) => (
                  <li key={room.id}>
                    <Link
                      aria-current={room.id === roomId ? "page" : undefined}
                      className={`flex items-center gap-3 px-4 py-4 transition ${
                        room.id === roomId
                          ? "bg-[#f0f5ee]"
                          : "hover:bg-[#f8faf7]"
                      }`}
                      href={`/chatlobby/${encodeURIComponent(room.id)}`}
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#eff4ed] font-bold text-[#537354]">
                        {Array.from(room.peerName)[0] ?? "이"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-bold text-[#2f3d33]">
                            {room.peerName}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#9aa198]">
                            {room.time}
                          </span>
                        </span>
                        <span className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-xs text-[#8a9387]">
                            {room.lastMessage}
                          </span>
                          {room.unreadCount > 0 ? (
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#3c7653] text-[10px] font-bold text-white">
                              {room.unreadCount}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 block truncate text-[10px] text-[#9aa198]">
                          {room.subject} · {room.category}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-10 text-center text-sm text-[#939b91]">
                {rooms.length === 0
                  ? "아직 나눈 대화가 없어요."
                  : "검색 결과가 없습니다."}
              </p>
            )}
          </aside>

          <section
            aria-label="대화 내용"
            className="flex min-h-0 min-w-0 flex-col"
          >
            <header className="flex items-center gap-3 border-b border-[#edf0eb] px-4 py-3 sm:px-6 sm:py-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#eff4ed] font-bold text-[#537354]">
                {activeRoom ? Array.from(activeRoom.peerName)[0] ?? "이" : "💬"}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-bold text-[#2f3d33]">
                  {activeRoom?.peerName ?? "대화"}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#8a9387]">
                  {activeRoom
                    ? `${activeRoom.subject} · ${activeRoom.category}`
                    : "대화방 정보를 불러오는 중이에요..."}
                </p>
              </div>
              <Link
                className="rounded-lg border border-[#e2e8df] px-3 py-2 text-xs font-semibold text-[#647064] transition hover:bg-[#f8faf7] md:hidden"
                href="/chatlobby"
              >
                목록
              </Link>
            </header>

            <div
              aria-live="polite"
              className="flex-1 space-y-3 overflow-y-auto bg-[#f7f8f5] px-3 py-5 sm:px-6"
            >
              {messagesLoading && messages.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#939b91]">
                  대화 내용을 불러오는 중이에요...
                </p>
              ) : messagesError && messages.length === 0 ? (
                <p
                  aria-live="assertive"
                  className="mx-auto max-w-md rounded-xl border border-rose-100 bg-white px-4 py-3 text-center text-sm text-rose-700"
                  role="alert"
                >
                  {messagesError}
                </p>
              ) : messages.length > 0 ? (
                messages.map((message) => {
                  const isMine = message.senderId === userId;
                  return (
                    <div
                      className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      key={message.id}
                    >
                      <div className="flex max-w-[88%] items-end gap-1.5 sm:max-w-[75%]">
                        {isMine ? (
                          <span className="shrink-0 text-[10px] text-[#92998f]">
                            {message.time}
                          </span>
                        ) : null}
                        <div
                          className={`rounded-2xl px-4 py-2.5 shadow-sm ${
                            isMine
                              ? "rounded-br-sm bg-[#d9edcf] text-[#29382b]"
                              : "rounded-bl-sm border border-[#e8ebe5] bg-white text-[#384638]"
                          }`}
                        >
                          {!isMine ? (
                            <p className="mb-1 text-[10px] font-bold text-[#71806e]">
                              {message.senderName}
                            </p>
                          ) : null}
                          <p className="whitespace-pre-wrap break-words text-sm leading-6">
                            {message.content}
                          </p>
                        </div>
                        {!isMine ? (
                          <span className="shrink-0 text-[10px] text-[#92998f]">
                            {message.time}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="grid h-full min-h-48 place-items-center text-center">
                  <p className="text-sm text-[#939b91]">
                    아직 대화가 없어요. 첫 메시지를 보내 보세요.
                  </p>
                </div>
              )}
              {messagesError && messages.length > 0 ? (
                <p
                  aria-live="assertive"
                  className="mx-auto max-w-md rounded-lg bg-rose-50 px-3 py-2 text-center text-xs text-rose-700"
                  role="alert"
                >
                  {messagesError}
                </p>
              ) : null}
              <div ref={bottomRef} />
            </div>

            <form
              className="flex items-end gap-2 border-t border-[#edf0eb] bg-white p-3 sm:p-4"
              onSubmit={handleSendMessage}
            >
              <label className="sr-only" htmlFor="chat-message">
                메시지 입력
              </label>
              <textarea
                className="max-h-36 min-h-11 flex-1 resize-none rounded-xl border border-[#e2e8df] bg-[#fbfcfa] px-3 py-2.5 text-sm leading-5 outline-none focus:border-[#78a27c]"
                id="chat-message"
                maxLength={1000}
                onChange={(event) => setDraftMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="메시지를 입력하세요 (Enter 전송, Shift+Enter 줄바꿈)"
                value={draftMessage}
              />
              <button
                className="h-11 shrink-0 rounded-xl bg-[#3c7653] px-4 text-sm font-bold text-white transition hover:bg-[#28583d] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={
                  sendingMessage || messagesLoading || !draftMessage.trim()
                }
                type="submit"
              >
                {sendingMessage ? "전송 중" : "전송"}
              </button>
            </form>
          </section>
        </section>
      </main>
    </div>
  );
}
