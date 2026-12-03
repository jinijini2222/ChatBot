"use client";

import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setLoading(false);
    if (res.ok) {
      // 같은 사이트 안의 주소로만 돌아감 (다른 사이트로 보내는 링크 악용 방지)
      const next = new URLSearchParams(window.location.search).get("next") ?? "/";
      window.location.href = /^\/(promo)?(\?project=[a-z0-9-]{6,64})?$/.test(next) ? next : "/";
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "로그인에 실패했습니다.");
    }
  }

  return (
    <main className="flex min-h-full items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-black/5">
        <h1 className="text-xl font-bold">상세페이지 챗봇</h1>
        <p className="mt-1 text-sm text-gray-500">비밀번호를 입력해 주세요.</p>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-6 w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-brand"
          placeholder="비밀번호"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading || !password}
          className="mt-4 w-full rounded-lg bg-brand py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {loading ? "확인 중…" : "들어가기"}
        </button>
      </form>
    </main>
  );
}
