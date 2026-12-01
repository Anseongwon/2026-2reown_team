import { Suspense, type ReactNode } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export const instant = false;

export default function AdminLayout({
  children,
}: LayoutProps<"/adminpage">) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="min-h-screen bg-[#f8f9f6] px-5 py-10 text-sm text-[#738071] sm:px-8 sm:py-14"
        >
          관리자 페이지를 불러오는 중...
        </main>
      }
    >
      <AdminRequestContent>{children}</AdminRequestContent>
    </Suspense>
  );
}

async function AdminRequestContent({ children }: { children: ReactNode }) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=%2Fadminpage");
  }

  if (!session.user.id) {
    redirect("/");
  }

  if (session.user.role !== "admin") {
    redirect("/");
  }

  return children;
}
