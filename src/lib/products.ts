export type ProductStatus = "selling" | "sold";

export type Product = {
  id: string;
  createdAt: string;
  title: string;
  category: string;
  location: string;
  price: number;
  views: number;
  likes: number;
  time: string;
  icon: string;
  background: string;
  status: ProductStatus;
  description?: string;
  images?: string[];
  sellerId?: string;
  sellerName?: string;
};

export type ProductSortOption =
  | "추천"
  | "최신순"
  | "인기순"
  | "낮은 가격순";

export type ProductFilters = {
  search?: string;
  category?: string;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
};

export function getPriceRangeError(minPrice?: number, maxPrice?: number): string {
  if (
    [minPrice, maxPrice].some(
      (price) => price !== undefined && (!Number.isFinite(price) || price < 0),
    )
  ) {
    return "가격은 0 이상의 숫자로 입력해 주세요.";
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return "최대 가격은 최소 가격 이상으로 입력해 주세요.";
  }
  return "";
}

export function filterProducts<T extends Product>(
  items: T[],
  filters: ProductFilters = {},
): T[] {
  const { search = "", category, location, minPrice, maxPrice } = filters;
  if (getPriceRangeError(minPrice, maxPrice)) return [];

  const keyword = search.trim().toLowerCase();
  return items.filter(
    (product) =>
      (!category || product.category === category) &&
      (!location || product.location === location) &&
      (!keyword ||
        `${product.title} ${product.category} ${product.location}`
          .toLowerCase()
          .includes(keyword)) &&
      (minPrice === undefined || product.price >= minPrice) &&
      (maxPrice === undefined || product.price <= maxPrice),
  );
}

function getCreatedTime(product: Product): number {
  const timestamp = Date.parse(product.createdAt);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getRecommendationScore(product: Product, now: number): number {
  const ageDays = Math.max(0, (now - getCreatedTime(product)) / 86_400_000);
  const likes = Number.isFinite(product.likes) ? Math.max(0, product.likes) : 0;
  const views = Number.isFinite(product.views) ? Math.max(0, product.views) : 0;

  // Favor interest in recent listings, with likes weighted above passive views.
  return (1 + 3 * Math.log1p(likes) + Math.log1p(views)) / (1 + ageDays / 7);
}

export function sortProducts<T extends Product>(
  items: T[],
  sort: ProductSortOption,
  now: number = Date.now(),
): T[] {
  switch (sort) {
    case "추천":
      return items
        .map((product) => ({ product, score: getRecommendationScore(product, now) }))
        .sort(
          (a, b) =>
            Number(a.product.status === "sold") - Number(b.product.status === "sold") ||
            b.score - a.score ||
            getCreatedTime(b.product) - getCreatedTime(a.product) ||
            a.product.id.localeCompare(b.product.id),
        )
        .map(({ product }) => product);
    case "최신순":
      return [...items].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
    case "인기순":
      return [...items].sort((a, b) => b.likes - a.likes);
    case "낮은 가격순":
      return [...items].sort((a, b) => a.price - b.price);
    default:
      return items;
  }
}

export function formatPrice(price: number): string {
  return `${price.toLocaleString("ko-KR")}원`;
}

export function formatRelativeTime(createdAt: Date): string {
  const diffMs = Date.now() - createdAt.getTime();
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000));

  if (diffMinutes < 1) return "방금 전";
  if (diffMinutes < 60) return `${diffMinutes}분 전`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}시간 전`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "어제";
  if (diffDays < 7) return `${diffDays}일 전`;

  const year = createdAt.getFullYear();
  const month = String(createdAt.getMonth() + 1).padStart(2, "0");
  const day = String(createdAt.getDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}
