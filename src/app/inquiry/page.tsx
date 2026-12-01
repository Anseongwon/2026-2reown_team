import { Suspense } from "react";
import { auth } from "@/auth";
import InquiryClient from "./InquiryClient";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export default function InquiryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14">
          관리자 문의를 불러오는 중...
        </main>
      }
    >
      <InquiryRequestContent />
    </Suspense>
  );
}

async function InquiryRequestContent() {
  await connection();
  const session = await auth();

  if (!session?.user.id) {
    redirect("/login?callbackUrl=%2Finquiry");
  }

  return <InquiryClient userId={session.user.id} />;
}