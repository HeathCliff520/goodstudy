"use client";

import {
  BookOpen,
  Bot,
  BrainCircuit,
  FileCode2,
  FileUp,
  Home,
  Settings,
  Target,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAiStore } from "@/stores/ai-store";

const NAV_ITEMS = [
  { href: "/", label: "概览", icon: Home },
  { href: "/courses", label: "课程笔记", icon: BookOpen },
  { href: "/editor", label: "在线编辑器", icon: FileCode2 },
  { href: "/questions", label: "题库模考", icon: Target },
  { href: "/import", label: "多格式导入", icon: FileUp },
  { href: "/settings", label: "备份设置", icon: Settings },
];

export function TopNav() {
  const pathname = usePathname();
  const openDrawer = useAiStore((state) => state.openDrawer);

  if (pathname === "/unlock") {
    return null;
  }

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-bold tracking-tight">
          <BrainCircuit className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <span>GoodStudy</span>
        </Link>

        <div className="flex items-center gap-2 overflow-x-auto">
          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/courses"
                    ? pathname.startsWith("/courses") ||
                      (pathname.startsWith("/notes") && !pathname.endsWith("/edit"))
                    : item.href === "/editor"
                      ? pathname.startsWith("/editor") || pathname.endsWith("/edit")
                      : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openDrawer()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>AI 助教</span>
          </button>
        </div>
      </div>
    </header>
  );
}
