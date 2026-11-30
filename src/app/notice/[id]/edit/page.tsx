import { Suspense } from "react";
import { notFound } from "next/navigation";
import NoticeForm from "@/components/NoticeForm";
import { getNoticeById } from "@/lib/notices";

type EditNoticePageProps = {
  params: Promise<{ id: string }>;
};

async function EditNotice({ params }: EditNoticePageProps) {
  const { id } = await params;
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
