import Link from "next/link";
import { Suspense } from "react";
import { listAdminUsers } from "@/lib/admin-users";
import UserAccountActions from "./UserAccountActions";

const statusLabels = {
  active: "활성",
  suspended: "정지",
  deleted: "탈퇴",
} as const;

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminUserPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          회원 목록을 불러오는 중...
        </main>
      }
    >
      <AdminUserContent />
    </Suspense>
  );
}

async function AdminUserContent() {
  const users = await listAdminUsers();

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
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              유저 관리
            </h1>
            <p className="mt-2 text-sm text-[#738071]">
              계정을 정지·해제하거나 탈퇴 처리할 수 있습니다.
            </p>
          </div>
          <p className="text-sm font-semibold text-[#738071]">
            전체 {users.length}명
          </p>
        </div>

        {users.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            가입된 사용자가 없습니다.
          </p>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-[#e7ece5] bg-white">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_100px_100px_160px_minmax(190px,auto)] gap-4 border-b border-[#edf0eb] bg-[#f8faf7] px-5 py-3 text-xs font-bold text-[#738071] lg:grid">
              <span>이름</span>
              <span>이메일</span>
              <span>권한</span>
              <span>계정 상태</span>
              <span>가입 일시</span>
              <span>관리</span>
            </div>
            <ul className="divide-y divide-[#edf0eb]">
              {users.map((user) => (
                <li
                  className="grid gap-3 px-5 py-4 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_100px_100px_160px_minmax(190px,auto)] lg:items-center lg:gap-4"
                  key={user.id}
                >
                  <span className="font-bold">{user.name}</span>
                  <span className="break-all text-[#647064]">{user.email}</span>
                  <span>
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                        user.role === "admin"
                          ? "bg-[#eaf2e8] text-[#315d3d]"
                          : "bg-[#f1f3ef] text-[#687367]"
                      }`}
                    >
                      {user.role === "admin" ? "관리자" : "일반 사용자"}
                    </span>
                  </span>
                  <span>
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                        user.status === "active"
                          ? "bg-[#eaf2e8] text-[#315d3d]"
                          : user.status === "suspended"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-[#f1f3ef] text-[#687367]"
                      }`}
                    >
                      {statusLabels[user.status]}
                    </span>
                  </span>
                  <time
                    className="text-xs text-[#8a9387]"
                    dateTime={user.createdAt?.toISOString()}
                  >
                    {user.createdAt
                      ? formatDate(user.createdAt)
                      : "날짜 정보 없음"}
                  </time>
                  <UserAccountActions
                    status={user.status}
                    userId={user.id}
                    userName={user.name}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}