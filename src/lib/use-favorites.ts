"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

const changeEvent = "reown-account-favorites-change";
const empty: string[] = [];

export function useFavorites() {
  const { data: session } = useSession();
  const account = session?.user.id;
  const [data, setData] = useState<{ account: string; ids: string[] }>();
  const [error, setError] = useState("");
  const busy = useRef(new Set<string>());
  const favorites = data && data.account === account ? data.ids : empty;

  useEffect(() => {
    if (!account) return;
    let controller: AbortController | undefined;
    async function load() {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const ids: string[] = [];
        let cursor: string | null = null;
        do {
          const query: string = cursor ? `?beforeId=${encodeURIComponent(cursor)}` : "";
          const response = await fetch("/api/favorites" + query, { signal: current.signal, cache: "no-store" });
          if (!response.ok) throw new Error("찜 목록을 불러오지 못했어요.");
          const page = await response.json() as { ids: string[]; nextCursor: string | null };
          ids.push(...page.ids);
          cursor = page.nextCursor;
        } while (cursor);
        if (!current.signal.aborted && account) setData({ account, ids });
      } catch {
        if (!current.signal.aborted) setError("찜 목록을 불러오지 못했어요.");
      }
    }
    void load();
    window.addEventListener(changeEvent, load);
    return () => {
      controller?.abort();
      window.removeEventListener(changeEvent, load);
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
      setData((previous) => {
        if (previous?.account !== account) return previous;
        const updated = new Set(previous.ids);
        if (favorited) updated.add(id);
        else updated.delete(id);
        return { account, ids: [...updated] };
      });
      window.dispatchEvent(new Event(changeEvent));
    } catch (error) {
      setError(error instanceof Error ? error.message : "찜 상태를 저장하지 못했어요.");
    } finally {
      busy.current.delete(id);
    }
  }

  return { favorites, toggleFavorite, error };
}
