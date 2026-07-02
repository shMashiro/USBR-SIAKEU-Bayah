'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  AlertCircle,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Calendar,
  UserCircle,
  Database,
  ChevronLeft,
  Menu,
  Landmark,
  Settings2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

/* ------------------------------------------------------------------ */
/*  Navigation definition                                             */
/* ------------------------------------------------------------------ */

const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { label: 'Dashboard', href: '/', icon: LayoutDashboard },
      { label: 'Mahasiswa', href: '/mahasiswa', icon: Users },
      { label: 'Pembayaran', href: '/pembayaran', icon: CreditCard },
      { label: 'Tunggakan', href: '/tunggakan', icon: AlertCircle },
      { label: 'ACC Kemahasiswaan', href: '/acc-kemahasiswaan', icon: ClipboardCheck },
      { label: 'Laporan', href: '/laporan', icon: FileText },
    ],
  },
  {
    title: 'Pengaturan',
    items: [
      { label: 'Semester', href: '/pengaturan/semester', icon: Calendar },
      { label: 'Setting Tagihan', href: '/pengaturan/setting-tagihan', icon: Settings2 },
      { label: 'Profil', href: '/pengaturan/profil', icon: UserCircle },
    ],
  },
  {
    items: [
      { label: 'Backup', href: '/backup', icon: Database },
    ],
  },
];

const SIDEBAR_WIDTH_EXPANDED = 260;
const SIDEBAR_WIDTH_COLLAPSED = 64;
const LS_KEY = 'siakeu_sidebar_collapsed';

/* ------------------------------------------------------------------ */
/*  Tooltip wrapper (visible only when sidebar collapsed)             */
/* ------------------------------------------------------------------ */

function Tooltip({
  label,
  show,
  children,
}: {
  label: string;
  show: boolean;
  children: React.ReactNode;
}) {
  if (!show) return <>{children}</>;

  return (
    <div className="relative group">
      {children}
      <div
        role="tooltip"
        className="
          pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2
          whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-white
          opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-[100]
          shadow-lg
        "
      >
        {label}
        {/* arrow */}
        <span className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  NavLink component                                                 */
/* ------------------------------------------------------------------ */

function NavLink({
  item,
  isActive,
  collapsed,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
}) {
  const Icon = item.icon;

  return (
    <Tooltip label={item.label} show={collapsed}>
      <Link
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        className={`
          flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium
          transition-colors duration-200 group
          ${collapsed ? 'justify-center' : ''}
          ${
            isActive
              ? 'bg-white/15 text-white'
              : 'text-white/70 hover:bg-white/10 hover:text-white'
          }
        `}
      >
        <Icon size={20} className="shrink-0" aria-hidden="true" />
        {!collapsed && (
          <span className="truncate transition-opacity duration-300">
            {item.label}
          </span>
        )}
      </Link>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/*  Sidebar component                                                 */
/* ------------------------------------------------------------------ */

export interface SidebarProps {
  /** On mobile, controls whether the overlay sidebar is open */
  mobileOpen?: boolean;
  /** Callback to close the mobile overlay */
  onMobileClose?: () => void;
}

export default function Sidebar({ mobileOpen, onMobileClose }: SidebarProps) {
  const pathname = usePathname();

  /* ---- collapsed state (persisted) ---- */
  const [collapsed, setCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored === 'true') setCollapsed(true);
    } catch {
      // localStorage unavailable – ignore
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LS_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  /* ---- helpers ---- */
  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  const sidebarWidth = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  /* Prevent flash of incorrect width before hydration */
  if (!mounted) return null;

  /* ---- sidebar content ---- */
  const sidebarContent = (
    <aside
      style={{ width: sidebarWidth }}
      className="
        flex h-screen flex-col bg-primary text-white
        transition-[width] duration-300 ease-in-out
        overflow-hidden shrink-0
      "
      aria-label="Menu navigasi utama"
    >
      {/* ---- Logo & Toggle ---- */}
      <div className="flex items-center justify-between px-3 py-4 border-b border-white/10">
        <div className={`flex items-center gap-2.5 overflow-hidden ${collapsed ? 'justify-center w-full' : ''}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Landmark size={20} className="text-white" aria-hidden="true" />
          </div>
          {!collapsed && (
            <span className="text-lg font-bold tracking-wide whitespace-nowrap">
              SIAKEU
            </span>
          )}
        </div>
        {/* Toggle button – hidden on mobile overlay */}
        <button
          onClick={toggleCollapsed}
          className="
            hidden lg:flex h-8 w-8 items-center justify-center rounded-md
            text-white/70 hover:bg-white/10 hover:text-white
            transition-colors duration-200
          "
          aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
        >
          {collapsed ? <Menu size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      {/* ---- Navigation ---- */}
      <nav className="flex-1 overflow-y-auto sidebar-scrollbar px-2 py-3 space-y-1">
        {NAV_SECTIONS.map((section, sectionIdx) => (
          <div key={sectionIdx}>
            {/* Section separator (except first) */}
            {sectionIdx > 0 && (
              <div className="my-3 border-t border-white/10" />
            )}

            {/* Section title */}
            {section.title && !collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                {section.title}
              </p>
            )}

            {/* Items */}
            <ul className="space-y-0.5" role="list">
              {section.items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    item={item}
                    isActive={isActive(item.href)}
                    collapsed={collapsed}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* ---- Version ---- */}
      <div className="border-t border-white/10 px-3 py-3">
        {!collapsed ? (
          <p className="text-[10px] text-white/30 text-center">
            SIAKEU v1.0.0
          </p>
        ) : (
          <p className="text-[10px] text-white/30 text-center">v1</p>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* ---- Desktop sidebar ---- */}
      <div className="hidden lg:block">{sidebarContent}</div>

      {/* ---- Mobile overlay ---- */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* backdrop */}
          <div
            className="absolute inset-0 bg-black/50 animate-fade-in"
            onClick={onMobileClose}
            aria-hidden="true"
          />
          {/* drawer */}
          <div
            className="relative animate-scale-in"
            style={{ width: SIDEBAR_WIDTH_EXPANDED }}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
