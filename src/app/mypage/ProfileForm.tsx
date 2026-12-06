"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function ProfileForm({ name, region, regions }: { name: string; region: string | null; regions: string[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), region: form.get("region") || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage("내 정보를 저장했어요.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "내 정보를 저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="mt-5 grid gap-3 border-t border-[#e7ece5] pt-5 text-sm">
      <label className="grid gap-1">이름<input name="name" required maxLength={60} defaultValue={name} className="rounded-lg border p-2" /></label>
      <label className="grid gap-1">내 지역<select name="region" defaultValue={region ?? ""} className="rounded-lg border p-2">
        <option value="">설정 안 함</option>
        {[...new Set([...(region ? [region] : []), ...regions])].map((option) => <option key={option} value={option}>{option}</option>)}
      </select></label>
      <button disabled={saving} className="justify-self-start rounded-lg bg-[#3c7653] px-4 py-2 font-bold text-white disabled:opacity-60">저장</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
