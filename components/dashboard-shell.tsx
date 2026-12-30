"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, ChartNoAxesCombined, House, Settings2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const navigation: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "홈", href: "/dashboard", icon: House },
  { label: "장부", href: "/dashboard/transactions", icon: ChartNoAxesCombined },
  { label: "재고", href: "/dashboard/inventory", icon: Boxes },
  { label: "설정", href: "/dashboard/settings", icon: Settings2 }
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-stone-200 bg-white px-5 py-7 lg:flex lg:flex-col">
        <Link href="/dashboard" className="text-lg font-extrabold tracking-wide text-brand-700">
          PILOT ERP
        </Link>
        <p className="mt-1 text-xs text-stone-400">사업 운영을 한곳에서</p>
        <nav className="mt-10 space-y-1">
          {navigation.map(({ label, href, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  active ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl bg-stone-50 p-4">
          <p className="text-sm font-semibold">내 사업장</p>
          <p className="mt-1 text-xs text-stone-500">업종 정보를 설정해 주세요</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-stone-200 bg-white/95 px-5 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="font-extrabold tracking-wide text-brand-700">PILOT ERP</Link>
          <span className="text-xs text-stone-500">내 사업장</span>
        </header>
        <main className="px-4 pb-24 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-10">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-stone-200 bg-white px-2 pb-[env(safe-area-inset-bottom)] pt-2 lg:hidden">
        {navigation.map(({ label, href, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-1 py-1 text-[11px] ${
                active ? "font-semibold text-brand-700" : "text-stone-500"
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.4 : 1.8} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
