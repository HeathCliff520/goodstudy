"use client";

import { Archive, Bot, CheckCircle2, Database, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

export function SettingsWorkspace() {
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    baseUrl: string;
    model: string;
  } | null>(null);
  const [lockStatus, setLockStatus] = useState<{
    lockEnabled: boolean;
    unlocked: boolean;
  } | null>(null);
  const [dbStatus, setDbStatus] = useState<string>("checking");

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d) => setAiStatus(d))
      .catch(() => {});

    fetch("/api/auth/lock")
      .then((r) => r.json())
      .then((d) => setLockStatus(d))
      .catch(() => {});

    fetch("/api/health")
      .then((r) => r.json())
      .then((d: { database?: string }) => setDbStatus(d.database ?? "unknown"))
      .catch(() => setDbStatus("error"));
  }, []);

  async function handleLockNow() {
    await fetch("/api/auth/lock", { method: "DELETE" });
    window.location.href = "/unlock";
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">数据备份与系统设置</h1>
        <p className="mt-1 text-xs text-slate-500">
          一键导出标准 Markdown 纯文本压缩包，避免数据锁定；查看 Neon、DeepSeek 与个人访问锁状态。
        </p>
      </div>

      {/* Full Backup Export */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Archive className="mt-0.5 h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-sm font-semibold">全库纯文本打包导出（.zip）</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                将全部课程目录（courses.json）、定理笔记（notes/*.md）与题库（questions/*.md）还原为带 YAML Frontmatter 的纯文本压缩包。
              </p>
            </div>
          </div>

          <a
            href="/api/sync/export"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>立即导出 .zip</span>
          </a>
        </div>
      </section>

      {/* Environment Status Cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
            <Database className="h-4 w-4 text-emerald-600" />
            <span>Neon PostgreSQL</span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            状态：<span className="font-mono font-medium">{dbStatus}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
            <Bot className="h-4 w-4 text-blue-600" />
            <span>AI 助教服务</span>
          </div>
          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <div>状态：{aiStatus?.configured ? "已配置 Key" : "未配置"}</div>
            {aiStatus?.model && (
              <div className="truncate font-mono text-[11px] text-slate-400">
                默认模型：{aiStatus.model}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
            {lockStatus?.lockEnabled ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <Lock className="h-4 w-4 text-slate-400" />
            )}
            <span>个人访问密码锁</span>
          </div>
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div>
              {lockStatus?.lockEnabled ? (
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>已启用保护</span>
                </span>
              ) : (
                <span>未启用（可在 .env 设置 PERSONAL_ACCESS_KEY 开启）</span>
              )}
            </div>
            {lockStatus?.lockEnabled && (
              <button
                type="button"
                onClick={handleLockNow}
                className="rounded border border-slate-200 px-2.5 py-1 text-[11px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                立即锁定会话
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
