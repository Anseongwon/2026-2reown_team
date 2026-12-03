import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import NoticeForm from "@/components/NoticeForm";

async function NewNotice() {
  await connection();
  const session = await auth();

  if (!session?.user.id) {
    redirect("/login?callbackUrl=%2Fnotice%2Fnew");
  }
  if (session.user.role !== "admin") {
    redirect("/notice");
  }

  return <NoticeForm />;
}

export default function NewNoticePage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-14 text-center text-sm text-[#687367]"
        >
          작성 권한을 확인하는 중...
        </main>
      }
    >
      <NewNotice />
    </Suspense>
  );
}
