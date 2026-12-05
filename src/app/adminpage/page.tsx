import Link from "next/link";

const adminSections = [
  {
    href: "/adminpage/report",
    title: "신고 관리",
    description: "접수된 신고를 확인하고 관리합니다.",
  },
  {
    href: "/adminpage/inquiry",
    title: "문의 관리",
    description: "관리자에게 접수된 문의만 확인합니다.",
  },
  {
    href: "/adminpage/chat",
    title: "채팅 내역",
    description: "사용자 간 채팅 기록을 문의와 구분해 확인합니다.",
  },
  {
    href: "/adminpage/user",
    title: "유저 관리",
    description: "가입한 사용자와 관리자 계정을 확인합니다.",
  },
  {
    href: "/adminpage/product",
    title: "상품 관리",
    description: "사용자가 등록한 상품을 확인하고 관리합니다.",
  },
  {
    href: "/adminpage/review",
    title: "후기 관리",
    description: "사용자에게 작성된 거래 후기를 확인하고 삭제합니다.",
  },
];

export default function AdminPage() {
  return (
    <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-[#263229] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#7da17d]">
              REOWN ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
              관리자 페이지
            </h1>
            <p className="mt-3 text-sm text-[#738071]">
              관리할 항목을 선택해 주세요.
            </p>
          </div>
          <Link
            className="rounded-xl border border-[#dfe6dc] bg-white px-4 py-2 text-sm font-bold text-[#3c7653] transition hover:border-[#cbdcc7] hover:bg-[#f8faf7]"
            href="/"
          >
            홈으로
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {adminSections.map((section) => (
            <Link
              className="rounded-2xl border border-[#e7ece5] bg-white p-6 transition hover:border-[#cbdcc7] hover:shadow-sm"
              href={section.href}
              key={section.href}
            >
              <h2 className="font-bold">{section.title}</h2>
              <p className="mt-2 text-sm text-[#738071]">
                {section.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}