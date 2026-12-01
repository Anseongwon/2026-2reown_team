import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { listAdminProducts } from "@/lib/products-db";
import ProductAdminActions from "./ProductAdminActions";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

export default function AdminProductPage() {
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
        <div className="mt-2">
          <h1 className="text-3xl font-extrabold tracking-tight">상품 관리</h1>
          <p className="mt-2 text-sm text-[#738071]">
            부적절한 상품을 검토하고 삭제할 수 있습니다. 최근 상품 최대 200개를 표시합니다.
          </p>
        </div>
        <Suspense fallback={<ProductListFallback />}>
          <AdminProductList />
        </Suspense>
      </div>
    </main>
  );
}

function ProductListFallback() {
  return (
    <p
      aria-busy="true"
      className="mt-6 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]"
      role="status"
    >
      상품 목록을 불러오는 중...
    </p>
  );
}

async function AdminProductList() {
  const products = await listAdminProducts();

  return (
    <>
      <p className="mt-4 text-right text-sm font-semibold text-[#738071]">
        표시 중 {products.length}개
      </p>
      {products.length === 0 ? (
        <p className="mt-3 rounded-xl border border-[#e7ece5] bg-white p-5 text-sm text-[#738071]">
          등록된 상품이 없습니다.
        </p>
      ) : (
        <ul className="mt-3 grid gap-4">
          {products.map((product) => (
            <li
              className="flex flex-col gap-4 rounded-2xl border border-[#e7ece5] bg-white p-4 sm:flex-row sm:items-center sm:p-5"
              key={product.id}
            >
              {product.images?.[0] ? (
                <Image
                  alt=""
                  className="size-24 shrink-0 rounded-xl bg-[#f3f5f1] object-cover"
                  height={96}
                  src={product.images[0]}
                  unoptimized={!product.images[0].startsWith("/")}
                  width={96}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="grid size-24 shrink-0 place-items-center rounded-xl text-4xl"
                  style={{ background: product.background }}
                >
                  {product.icon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words font-bold">{product.title}</h2>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      product.status === "sold"
                        ? "bg-[#f1f3ef] text-[#687367]"
                        : "bg-[#edf3e9] text-[#3c7653]"
                    }`}
                  >
                    {product.status === "sold" ? "거래 완료" : "판매 중"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#3c7653]">
                  {product.price.toLocaleString("ko-KR")}원
                </p>
                <p className="mt-2 text-xs text-[#738071]">
                  {product.category} · {product.location} · 판매자{" "}
                  {product.sellerName || "정보 없음"}
                </p>
                <time
                  className="mt-1 block text-xs text-[#8a9387]"
                  dateTime={product.createdAt}
                >
                  등록 {formatDate(product.createdAt)}
                </time>
                <Link
                  className="mt-2 inline-block text-xs font-semibold text-[#3c7653] hover:underline"
                  href={`/market/${encodeURIComponent(product.id)}`}
                >
                  상품 보기
                </Link>
              </div>
              <ProductAdminActions
                productId={product.id}
                productTitle={product.title}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
