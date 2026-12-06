"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

const changeEvent = "reown-account-favorites-change";
const empty: string[] = [];
const emptyCounts: Record<string, number> = {};
type FavoriteChange = { account: string; productId: string; favorited: boolean; favoriteCount: number };
type FavoriteState = { account: string; ids: string[]; counts: Record<string, number> };

function applyFavoriteChange(state: FavoriteState, change: FavoriteChange): FavoriteState {
  const ids = new Set(state.ids);
  if (change.favorited) ids.add(change.productId);
  else ids.delete(change.productId);
  return { ...state, ids: [...ids], counts: { ...state.counts, [change.productId]: change.favoriteCount } };
}

export function useFavorites() {
  const { data: session } = useSession();
  const account = session?.user.id;
  const [data, setData] = useState<FavoriteState>();
  const [error, setError] = useState("");
  const busy = useRef(new Set<string>());
  const favorites = data && data.account === account ? data.ids : empty;
  const favoriteCounts = data && data.account === account ? data.counts : emptyCounts;

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    const changesDuringLoad = new Map<string, FavoriteChange>();
    let loading = true;
    function onChange(event: Event) {
      const change = (event as CustomEvent<FavoriteChange>).detail;
      if (change?.account !== account) return;
      if (loading) changesDuringLoad.set(change.productId, change);
      setData((previous) => previous?.account === account ? applyFavoriteChange(previous, change) : previous);
    }
    async function load() {
      try {
        const ids: string[] = [];
        let cursor: string | null = null;
        do {
          const query: string = cursor ? `?beforeId=${encodeURIComponent(cursor)}` : "";
          const response = await fetch("/api/favorites" + query, { signal: controller.signal, cache: "no-store" });
          if (!response.ok) throw new Error("찜 목록을 불러오지 못했어요.");
          const page = await response.json() as { ids: string[]; nextCursor: string | null };
          ids.push(...page.ids);
          cursor = page.nextCursor;
        } while (cursor);
        if (!controller.signal.aborted && account) {
          let next: FavoriteState = { account, ids, counts: {} };
          for (const change of changesDuringLoad.values()) next = applyFavoriteChange(next, change);
          setData(next);
        }
      } catch {
        if (!controller.signal.aborted) setError("찜 목록을 불러오지 못했어요.");
      } finally {
        loading = false;
        changesDuringLoad.clear();
      }
    }
    window.addEventListener(changeEvent, onChange);
    void load();
    return () => {
      controller.abort();
      window.removeEventListener(changeEvent, onChange);
    };
  }, [account]);

  async function toggleFavorite(id: string) {
    if (!account) {
      setError("로그인하면 상품을 찜할 수 있어요.");
      return;
    }
    if (data?.account !== account || busy.current.has(id)) return;
    busy.current.add(id);
    setError("");
    try {
      const favorited = !favorites.includes(id);
      const response = await fetch(`/api/favorites/${encodeURIComponent(id)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ favorited }),
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw new Error(problem.error ?? "찜 상태를 저장하지 못했어요.");
      }
      const updated = await response.json() as Omit<FavoriteChange, "account">;
      window.dispatchEvent(new CustomEvent<FavoriteChange>(changeEvent, {
        detail: { ...updated, account },
      }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "찜 상태를 저장하지 못했어요.");
    } finally {
      busy.current.delete(id);
    }
  }

  return { favorites, favoriteCounts, toggleFavorite, error };
}
