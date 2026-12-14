"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Headset,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PlusCircle,
  X,
} from "lucide-react";
import { useAuth } from "@/client/auth-context";
import { ROLE_LABELS } from "@/lib/constants";

export function Sidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) return null;

  const navItems = [
    {
      href: "/dashboard",
      label: "Tổng quan",
      icon: LayoutDashboard,
      active: pathname === "/dashboard",
    },
    {
      href: "/tickets",
      label: "Danh sách yêu cầu",
      icon: ListChecks,
      active:
        pathname === "/tickets" ||
        (pathname.startsWith("/tickets/") && pathname !== "/tickets/new"),
    },
    ...(user.role === "CUSTOMER"
      ? [
          {
            href: "/tickets/new",
            label: "Tạo yêu cầu mới",
            icon: PlusCircle,
            active: pathname === "/tickets/new",
          },
        ]
      : []),
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Headset className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white">
                VNPT HelpDesk
              </div>
              <div className="text-xs text-blue-300">
                VNPT Kiến An – Hải Phòng
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Đóng menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-5 space-y-1.5 px-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  item.active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-800/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-white">
              {user.fullName}
            </span>
            <span className="shrink-0 rounded-md bg-blue-500/20 px-2 py-0.5 text-[11px] font-semibold text-blue-300 border border-blue-400/20">
              {ROLE_LABELS[user.role]}
            </span>
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-400">
            {user.email}
          </div>

          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-rose-500/50 hover:bg-rose-600 hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 shadow-xs lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Headset className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">VNPT HelpDesk</div>
            <div className="text-[11px] text-slate-500">Kiến An – Hải Phòng</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
          aria-label="Mở menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-68">
        {sidebarContent}
      </aside>
    </>
  );
}
