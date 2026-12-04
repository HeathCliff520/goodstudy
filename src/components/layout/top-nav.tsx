"use client";

import {
  BookOpen,
  Bot,
  BrainCircuit,
  FileCode2,
  FileUp,
  Home,
  Menu,
  Settings,
  Target,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAiStore } from "@/stores/ai-store";

const NAV_ITEMS = [
  { href: "/", label: "概览", shortLabel: "概览", icon: Home },
  { href: "/courses", label: "课程笔记", shortLabel: "课程", icon: BookOpen },
  { href: "/editor", label: "在线编辑器", shortLabel: "编辑", icon: FileCode2 },
  { href: "/questions", label: "题库模考", shortLabel: "题库", icon: Target },
  { href: "/import", label: "多格式导入", shortLabel: "导入", icon: FileUp },
  { href: "/settings", label: "备份设置", shortLabel: "设置", icon: Settings },
];

function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/courses") {
    return (
      pathname.startsWith("/courses") ||
      (pathname.startsWith("/notes") && !pathname.endsWith("/edit"))
    );
  }
  if (href === "/editor") {
    return pathname.startsWith("/editor") || pathname.endsWith("/edit");
  }
  return pathname.startsWith(href);
}

export function TopNav() {
  const pathname = usePathname();
  const openDrawer = useAiStore((state) => state.openDrawer);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (pathname === "/unlock") {
    return null;
  }

  const activeNavItem = NAV_ITEMS.find((item) => isNavItemActive(item.href, pathname));

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-bold tracking-tight">
            <BrainCircuit className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>GoodStudy</span>
          </Link>
          {activeNavItem && (
            <span className="truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300 md:hidden">
              {activeNavItem.label}
            </span>
          )}
        </div>

        {/* Tablet & Desktop Navigation */}
        <div className="hidden items-center gap-1.5 md:flex lg:gap-2">
          <nav className="flex items-center gap-0.5 lg:gap-1" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item.href, pathname);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition lg:px-2.5 ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="lg:hidden">{item.shortLabel}</span>
                  <span className="hidden lg:inline">{item.label}</span>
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

        {/* Mobile Actions */}
        <div className="flex items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openDrawer();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>AI 助教</span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "关闭导航菜单" : "打开导航菜单"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation Menu */}
      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-x-0 bottom-0 top-14 z-20 bg-slate-950/40 backdrop-blur-[1px] md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="移动端导航"
            className="relative z-30 border-t border-slate-200 bg-white px-3 py-3 shadow-lg dark:border-slate-800 dark:bg-slate-950 md:hidden"
          >
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item.href, pathname);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 active:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </>
      )}
    </header>
  );
}
