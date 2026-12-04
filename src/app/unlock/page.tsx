"use client";

import { Lock } from "lucide-react";
import { useState } from "react";

export default function UnlockPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "密码错误");
        return;
      }
      window.location.href = "/";
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-6"
      >
        <div className="flex items-center gap-2 text-base font-bold">
          <Lock className="h-5 w-5 shrink-0 text-blue-600" />
          <span>解锁 GoodStudy 个人知识库</span>
        </div>
        <p className="text-xs text-slate-500">
          当前已开启个人访问密码保护，请输入环境变量中配置的 `PERSONAL_ACCESS_KEY`。
        </p>

        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="输入访问密码..."
          className="w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-base outline-none focus:border-blue-500 dark:border-slate-700 sm:text-sm"
        />

        {error && <p className="text-xs text-rose-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 sm:py-2"
        >
          {submitting ? "验证中..." : "解锁进入"}
        </button>
      </form>
    </main>
  );
}
