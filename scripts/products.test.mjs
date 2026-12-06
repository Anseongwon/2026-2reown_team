import assert from "node:assert/strict";
import test from "node:test";
import {
  filterProducts,
  getPriceRangeError,
  sortProducts,
} from "../src/lib/products.ts";

const now = Date.parse("2026-12-04T00:00:00.000Z");

function product(overrides = {}) {
  return {
    id: "default",
    createdAt: new Date(now).toISOString(),
    title: "무선 키보드",
    category: "디지털기기",
    location: "성수동",
    price: 10_000,
    views: 0,
    likes: 0,
    time: "방금 전",
    icon: "",
    background: "",
    status: "selling",
    ...overrides,
  };
}

const ids = (items) => items.map((item) => item.id);
const prices = [
  product({ id: "free", price: 0 }),
  product({ id: "low", price: 5_000 }),
  product({ id: "middle", price: 10_000 }),
  product({ id: "high", price: 20_000 }),
];

test("empty bounds include all prices, while a zero maximum finds free products", () => {
  assert.deepEqual(filterProducts(prices), prices);
  assert.deepEqual(ids(filterProducts(prices, { maxPrice: 0 })), ["free"]);
});

test("price filtering includes both boundaries and supports either bound alone", () => {
  assert.deepEqual(ids(filterProducts(prices, { minPrice: 5_000, maxPrice: 10_000 })), ["low", "middle"]);
  assert.deepEqual(ids(filterProducts(prices, { minPrice: 10_000 })), ["middle", "high"]);
  assert.deepEqual(ids(filterProducts(prices, { maxPrice: 5_000 })), ["free", "low"]);
  assert.deepEqual(ids(filterProducts(prices, { minPrice: 10_000, maxPrice: 10_000 })), ["middle"]);
});

test("search, category, location and price constraints apply together", () => {
  const matching = product({ id: "match", title: "USB 키보드" });
  const items = [
    matching,
    product({ id: "title", title: "마우스" }),
    product({ id: "category", category: "기타" }),
    product({ id: "location", location: "역삼동" }),
    product({ id: "price", price: 50_000 }),
  ];
  assert.deepEqual(ids(filterProducts(items, {
    search: "  키보드  ", category: "디지털기기", location: "성수동",
    minPrice: 5_000, maxPrice: 15_000,
  })), ["match"]);
  assert.deepEqual(ids(filterProducts([matching], { search: "usb" })), ["match"]);
  assert.deepEqual(ids(filterProducts([matching], { search: "성수동" })), ["match"]);
  assert.deepEqual(ids(filterProducts([matching], { search: "디지털기기" })), ["match"]);
});

test("negative, non-finite and reversed price ranges show errors and no results", () => {
  for (const filters of [
    { minPrice: -1 }, { maxPrice: -1 }, { minPrice: NaN },
    { maxPrice: Infinity }, { minPrice: 20_000, maxPrice: 10_000 },
  ]) {
    assert.ok(getPriceRangeError(filters.minPrice, filters.maxPrice));
    assert.deepEqual(filterProducts(prices, filters), []);
  }
  assert.equal(getPriceRangeError(undefined, undefined), "");
  assert.equal(getPriceRangeError(0, 0), "");
});

test("recommendations prioritize available products over sold products", () => {
  const items = [
    product({ id: "sold", status: "sold", likes: 100, views: 10_000 }),
    product({ id: "available" }),
  ];
  assert.deepEqual(ids(sortProducts(items, "추천", now)), ["available", "sold"]);
});

test("recommendations use both views and likes, with stronger weight for likes", () => {
  const items = [
    product({ id: "none" }),
    product({ id: "viewed", views: 3 }),
    product({ id: "liked", likes: 3 }),
  ];
  assert.deepEqual(ids(sortProducts(items, "추천", now)), ["liked", "viewed", "none"]);
});

test("fresh listings can outrank old popular listings", () => {
  const items = [
    product({ id: "old", createdAt: "2025-12-04T00:00:00.000Z", likes: 100, views: 1_000 }),
    product({ id: "fresh" }),
  ];
  assert.deepEqual(ids(sortProducts(items, "추천", now)), ["fresh", "old"]);
});

test("recommendation ties are stable and malformed metrics do not break sorting", () => {
  const items = [product({ id: "b" }), product({ id: "a" })];
  assert.deepEqual(ids(sortProducts(items, "추천", now)), ["a", "b"]);
  assert.deepEqual(ids(sortProducts([
    product({ id: "invalid", createdAt: "invalid", likes: NaN, views: Infinity }),
    product({ id: "valid" }),
  ], "추천", now)), ["valid", "invalid"]);
});

test("other sort options retain their behavior and sorting does not mutate input", () => {
  const items = Object.freeze([
    Object.freeze(product({ id: "older", createdAt: "2026-12-01T00:00:00.000Z", likes: 10, price: 20_000 })),
    Object.freeze(product({ id: "newer", price: 5_000 })),
  ]);
  assert.deepEqual(ids(sortProducts(items, "최신순", now)), ["newer", "older"]);
  assert.deepEqual(ids(sortProducts(items, "인기순", now)), ["older", "newer"]);
  assert.deepEqual(ids(sortProducts(items, "낮은 가격순", now)), ["newer", "older"]);
  sortProducts(items, "추천", now);
  assert.deepEqual(ids(items), ["older", "newer"]);
});
