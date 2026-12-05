import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getReportById,
  type ReportReason,
  type ReportTargetType,
} from "@/lib/reports-db";

type PageProps = {
  params: Promise<{ id: string }>;
};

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

export default function AdminReportDetailPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          신고 내용을 불러오는 중...
        </main>
      }
    >
      <AdminReportDetailContent params={params} />
    </Suspense>
  );
}

async function AdminReportDetailContent({ params }: PageProps) {
  const { id } = await params;
  const report = await getReportById(id);

  if (!report) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap gap-4">
          <Link
            className="text-sm font-semibold text-[#687367] transition hover:text-[#315d3d]"
            href="/adminpage/report"
          >
            신고 목록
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
          <h1 className="text-3xl font-extrabold tracking-tight">신고 상세</h1>
          <span className="rounded-full bg-[#fff4e5] px-3 py-1 text-xs font-bold text-[#9a6a22]">
            {statusLabels[report.status] ?? report.status}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 rounded-2xl border border-[#e7ece5] bg-white p-5 text-sm sm:grid-cols-[120px_1fr] sm:p-7">
          <dt className="font-semibold text-[#738071]">접수 일시</dt>
          <dd>
            <time dateTime={report.createdAt.toISOString()}>
              {formatDate(report.createdAt)}
            </time>
          </dd>
          <dt className="font-semibold text-[#738071]">신고자</dt>
          <dd className="break-all">
            {report.reporterName}
            {report.reporterEmail ? ` (${report.reporterEmail})` : ""}
          </dd>
          <dt className="font-semibold text-[#738071]">신고 대상</dt>
          <dd>
            {targetLabels[report.targetType]} · {report.target}
          </dd>
          <dt className="font-semibold text-[#738071]">신고 사유</dt>
          <dd>{reasonLabels[report.reason]}</dd>
          <dt className="font-semibold text-[#738071]">상세 내용</dt>
          <dd className="whitespace-pre-wrap break-words leading-6">
            {report.details}
          </dd>
        </dl>
      </div>
    </main>
  );
}
