import Link from "next/link";
import { Suspense } from "react";
import {
  listReports,
  type ReportReason,
  type ReportTargetType,
} from "@/lib/reports-db";

const targetLabels: Record<ReportTargetType, string> = {
  product: "상품",
  user: "사용자",
  post: "게시글",
};

const reasonLabels: Record<ReportReason, string> = {
  fraud: "사기 또는 허위 정보",
  prohibited: "거래 금지 품목",
  harassment: "욕설 또는 괴롭힘",
  privacy: "개인정보 노출",
  other: "기타",
};

const statusLabels: Record<string, string> = {
  open: "접수",
  pending: "접수",
  resolved: "처리 완료",
  closed: "종료",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminReportPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          신고 목록을 불러오는 중...
        </main>
      }
    >
      <AdminReportContent />
    </Suspense>
  );
}

async function AdminReportContent() {
  const reports = await listReports();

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
          <h1 className="text-3xl font-extrabold tracking-tight">신고 관리</h1>
          <p className="text-sm font-semibold text-[#738071]">
            전체 {reports.length}건
          </p>
        </div>

        {reports.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
            접수된 신고가 없습니다.
          </p>
        ) : (
          <ul className="mt-6 grid gap-4">
            {reports.map((report) => (
              <li
                className="rounded-2xl border border-[#e7ece5] bg-white p-5 sm:p-6"
                key={report.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#fff4e5] px-3 py-1 text-xs font-bold text-[#9a6a22]">
                      {statusLabels[report.status] ?? report.status}
                    </span>
                    <span className="text-sm font-bold">
                      {targetLabels[report.targetType]} ·{" "}
                      {reasonLabels[report.reason]}
                    </span>
                  </div>
                  <time
                    className="text-xs text-[#8a9387]"
                    dateTime={report.createdAt.toISOString()}
                  >
                    {formatDate(report.createdAt)}
                  </time>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[110px_1fr]">
                  <dt className="font-semibold text-[#738071]">신고자</dt>
                  <dd className="break-all">
                    {report.reporterName}
                    {report.reporterEmail ? ` (${report.reporterEmail})` : ""}
                  </dd>
                  <dt className="font-semibold text-[#738071]">신고 대상</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {report.target}
                  </dd>
                  <dt className="font-semibold text-[#738071]">신고 내용</dt>
                  <dd className="line-clamp-2 whitespace-pre-wrap break-words leading-6">
                    {report.details}
                  </dd>
                </dl>
                <Link
                  className="mt-4 inline-block text-sm font-bold text-[#3c7653] hover:underline"
                  href={`/adminpage/report/${encodeURIComponent(report.id)}`}
                >
                  상세 내용 보기 →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}