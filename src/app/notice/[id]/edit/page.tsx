import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import NoticeForm from "@/components/NoticeForm";
import { getNoticeById } from "@/lib/notices";

type EditNoticePageProps = {
  params: Promise<{ id: string }>;
};

async function EditNotice({ params }: EditNoticePageProps) {
  await connection();
  const session = await auth();
  const { id } = await params;

  if (!session?.user.id) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/notice/${id}/edit`)}`);
  }
  if (session.user.role !== "admin") {
    redirect("/notice");
  }

  const notice = await getNoticeById(id);

  if (!notice) {
    notFound();
  }

  return <NoticeForm initialNotice={notice} />;
}

export default function EditNoticePage(props: EditNoticePageProps) {
  return (
    <Suspense
      fallback={
        <main
          className="min-h-screen bg-[#f8f9f6] px-5 py-14 text-center text-sm text-[#687367]"
          aria-busy="true"
        >
          공지사항을 불러오는 중...
        </main>
      }
    >
      <EditNotice params={props.params} />
    </Suspense>
  );
}
