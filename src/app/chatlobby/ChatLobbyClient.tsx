"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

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

const categories: ChatCategory[] = ["거래", "동네", "문의"];

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function ChatLobbyClient({ userName }: { userName: string }) {
  const router = useRouter();
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [search, setSearch] = useState("");
  const [showNewRoomForm, setShowNewRoomForm] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<ChatCategory>("문의");
  const [formError, setFormError] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);

  const totalUnread = rooms.reduce((sum, room) => sum + room.unreadCount, 0);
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

  useEffect(() => {
    let active = true;

    async function loadRooms() {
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
        if (active) {
          setRoomsLoading(false);
        }
      }
    }

    void loadRooms();
    const intervalId = window.setInterval(() => void loadRooms(), 10000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  async function handleCreateRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setCreatingRoom(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientEmail, subject, category }),
      });
      const data = (await response.json()) as {
        error?: string;
        room?: ChatRoom;
      };
      if (!response.ok || !data.room) {
        throw new Error(data.error ?? "대화방을 만들지 못했어요.");
      }

      router.push(`/chatlobby/${encodeURIComponent(data.room.id)}`);
    } catch (error) {
      setFormError(getErrorMessage(error, "대화방을 만들지 못했어요."));
    } finally {
      setCreatingRoom(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9f6] text-[#263229]">
      <header className="sticky top-0 z-20 border-b border-[#e9ede7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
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
            <Link className="transition hover:text-[#315d3d]" href="/market">
              동네마켓
            </Link>
            <span aria-current="page" className="text-[#315d3d]">
              채팅
            </span>
            <Link className="transition hover:text-[#315d3d]" href="/mypage">
              마이페이지
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
        <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#97a095]">
              NEIGHBORHOOD CHAT
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#26392b]">
              채팅
            </h1>
            <p className="mt-2 text-sm text-[#738071]">
              {userName}님, 이웃과 나눈 대화를 확인해요.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#e6ebe4] bg-white px-4 py-3 text-sm shadow-sm">
              <p className="text-xs font-semibold text-[#8a9387]">
                읽지 않은 메시지
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#3c7653]">
                {totalUnread}개
              </p>
            </div>
            <button
              className="h-11 rounded-lg bg-[#3c7653] px-4 text-sm font-bold text-white transition hover:bg-[#28583d]"
              onClick={() => {
                setShowNewRoomForm((current) => !current);
                setFormError("");
              }}
              type="button"
            >
              새 대화
            </button>
          </div>
        </section>

        {showNewRoomForm ? (
          <section className="mb-5 rounded-2xl border border-[#e7ece5] bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="font-bold">새 대화 시작하기</h2>
              <p className="mt-1 text-xs text-[#8a9387]">
                상대방의 가입 이메일과 대화 주제를 입력해 주세요.
              </p>
            </div>
            <form
              className="grid gap-3 sm:grid-cols-[1fr_1fr_150px_auto]"
              onSubmit={handleCreateRoom}
            >
              <label className="grid gap-1.5 text-xs font-semibold text-[#596653]">
                상대방 이메일
                <input
                  autoComplete="email"
                  className="h-10 rounded-lg border border-[#e2e8df] px-3 text-sm font-normal text-[#263229] outline-none focus:border-[#78a27c]"
                  onChange={(event) => setRecipientEmail(event.target.value)}
                  placeholder="neighbor@example.com"
                  required
                  type="email"
                  value={recipientEmail}
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#596653]">
                대화 주제
                <input
                  className="h-10 rounded-lg border border-[#e2e8df] px-3 text-sm font-normal text-[#263229] outline-none focus:border-[#78a27c]"
                  maxLength={80}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="예: 원목 의자 거래"
                  required
                  value={subject}
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#596653]">
                유형
                <select
                  className="h-10 rounded-lg border border-[#e2e8df] bg-white px-3 text-sm font-normal text-[#263229] outline-none focus:border-[#78a27c]"
                  onChange={(event) =>
                    setCategory(event.target.value as ChatCategory)
                  }
                  value={category}
                >
                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="mt-auto h-10 rounded-lg border border-[#dce6da] px-4 text-sm font-bold text-[#3c7653] transition hover:bg-[#f5f8f3] disabled:opacity-60"
                disabled={creatingRoom}
                type="submit"
              >
                {creatingRoom ? "만드는 중..." : "대화 시작"}
              </button>
            </form>
            {formError ? (
              <p aria-live="polite" className="mt-3 text-xs text-rose-600" role="alert">
                {formError}
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="overflow-hidden rounded-2xl border border-[#e9ede7] bg-white shadow-sm">
          <div className="border-b border-[#edf0eb] p-4">
            <label className="flex h-10 items-center gap-2 rounded-lg border border-[#e6ebe4] bg-[#f8faf7] px-3 text-[#7b8579]">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="대화 검색"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9aa198]"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="상대방, 주제 또는 메시지 검색"
                type="search"
                value={search}
              />
            </label>
          </div>

          {roomsError ? (
            <p
              aria-live="polite"
              className="m-4 rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              role="alert"
            >
              {roomsError}
            </p>
          ) : null}

          {roomsLoading && rooms.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#939b91]">
              채팅 목록을 불러오는 중이에요...
            </p>
          ) : visibleRooms.length > 0 ? (
            <ul className="divide-y divide-[#f0f2ee]">
              {visibleRooms.map((room) => (
                <li key={room.id}>
                  <Link
                    className="flex items-center gap-3 px-4 py-4 transition hover:bg-[#f8faf7] sm:px-5"
                    href={`/chatlobby/${encodeURIComponent(room.id)}`}
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eff4ed] text-lg font-bold text-[#537354]">
                      {Array.from(room.peerName)[0] ?? "이"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-bold text-[#2f3d33]">
                          {room.peerName}
                          <span className="font-normal text-[#8a9387]">
                            {" "}
                            · {room.subject}
                          </span>
                        </span>
                        <span className="shrink-0 text-[10px] text-[#9aa198]">
                          {room.time}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-3">
                        <span className="truncate text-xs text-[#8a9387]">
                          {room.lastMessage}
                        </span>
                        {room.unreadCount > 0 ? (
                          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#3c7653] text-[10px] font-bold text-white">
                            {room.unreadCount}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 inline-flex rounded-md bg-[#f3f6f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#798475]">
                        {room.category}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-14 text-center">
              <span
                aria-hidden="true"
                className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#eff4ed] text-2xl text-[#85a283]"
              >
                💬
              </span>
              <strong className="mt-3 block text-sm text-[#465044]">
                {rooms.length === 0
                  ? "아직 대화가 없어요"
                  : "검색 결과가 없습니다"}
              </strong>
              <p className="mt-1 text-xs leading-5 text-[#939b91]">
                {rooms.length === 0
                  ? "새 대화를 시작해 이웃에게 말을 걸어보세요."
                  : "검색어를 바꿔 다시 찾아보세요."}
              </p>
              {rooms.length === 0 ? (
                <button
                  className="mt-4 text-xs font-bold text-[#3c7653] hover:underline"
                  onClick={() => setShowNewRoomForm(true)}
                  type="button"
                >
                  새 대화 시작하기
                </button>
              ) : null}
            </div>
          )}
        </section>

        <p className="mt-4 text-center text-xs text-[#a0a69d]">
          대화를 선택하면 채팅방으로 이동합니다.
        </p>
      </main>
    </div>
  );
}
