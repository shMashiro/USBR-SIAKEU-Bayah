'use client';

import React from 'react';
import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, LogOut, User, Menu } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import NotificationBell from '@/components/layout/NotificationBell';

/* ------------------------------------------------------------------ */
/*  Path → Bahasa Indonesia label map                                 */
/* ------------------------------------------------------------------ */

const PATH_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/mahasiswa': 'Mahasiswa',
  '/pembayaran': 'Pembayaran',
  '/pembayaran/input': 'Input Pembayaran',
  '/tunggakan': 'Tunggakan',
  '/acc-kemahasiswaan': 'ACC Kemahasiswaan',
  '/laporan': 'Laporan',
  '/pengaturan': 'Pengaturan',
  '/pengaturan/angkatan': 'Angkatan',
  '/pengaturan/semester': 'Semester',
  '/pengaturan/profil': 'Profil',
  '/backup': 'Backup',
};

function getLabel(segment: string): string {
  return PATH_LABELS['/' + segment] ?? segment.charAt(0).toUpperCase() + segment.slice(1);
}

/* ------------------------------------------------------------------ */
/*  Breadcrumbs                                                       */
/* ------------------------------------------------------------------ */

function Breadcrumbs() {
  const pathname = usePathname();

  const segments = pathname === '/'
    ? []
    : pathname.split('/').filter(Boolean);

  const crumbs: { label: string; href: string }[] = [
    { label: 'Dashboard', href: '/' },
  ];

  let accumulated = '';
  for (const seg of segments) {
    accumulated += '/' + seg;
    crumbs.push({
      label: PATH_LABELS[accumulated] ?? getLabel(seg),
      href: accumulated,
    });
  }

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;

        return (
          <React.Fragment key={crumb.href}>
            {idx > 0 && (
              <ChevronRight
                size={14}
                className="text-muted shrink-0"
                aria-hidden="true"
              />
            )}
            {isLast ? (
              <span className="font-medium text-gray-900 truncate">
                {crumb.label}
              </span>
            ) : (
              <Link
                href={crumb.href}
                className="text-muted hover:text-gray-700 transition-colors truncate"
              >
                {crumb.label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  Avatar dropdown                                                   */
/* ------------------------------------------------------------------ */

function AvatarDropdown() {
  const { user, adminData, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  /* Close on outside click */
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  /* Close on Escape */
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const initials = user?.user_metadata?.full_name
    ? user.user_metadata.full_name
        .split(' ')
        .map((w: any) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'AD';

  const avatarUrl = adminData?.photoURL ?? user?.user_metadata?.avatar_url ?? null;

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((p) => !p)}
        className="
          flex items-center gap-2 rounded-full p-1 pr-3
          hover:bg-gray-100 transition-colors duration-200
        "
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Menu pengguna"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={user?.user_metadata?.full_name ?? 'Avatar'}
            className="h-8 w-8 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white text-xs font-semibold">
            {initials}
          </div>
        )}
        <span className="hidden md:block text-sm font-medium text-gray-700 truncate max-w-[120px]">
          {user?.user_metadata?.full_name ?? 'Admin'}
        </span>
      </button>

      {/* Dropdown */}
      {open && (
        <div
          className="
            absolute right-0 top-full mt-2 w-64 rounded-xl bg-white
            shadow-lg ring-1 ring-black/5 z-50
          "
          role="menu"
          aria-label="Menu profil"
        >
          {/* User info */}
          <div className="border-b border-gray-100 px-4 py-3">
            <p className="text-sm font-semibold text-gray-900 truncate">
              {user?.user_metadata?.full_name ?? 'Admin'}
            </p>
            <p className="text-xs text-muted truncate">
              {user?.email ?? '-'}
            </p>
          </div>

          {/* Links */}
          <div className="py-1">
            <Link
              href="/pengaturan/profil"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              role="menuitem"
            >
              <User size={16} className="text-muted" aria-hidden="true" />
              Profil
            </Link>
            <button
              onClick={async () => {
                setOpen(false);
                await signOut();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-danger hover:bg-red-50 transition-colors"
              role="menuitem"
            >
              <LogOut size={16} aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Topbar                                                            */
/* ------------------------------------------------------------------ */

export interface TopbarProps {
  /** Called when the mobile hamburger is pressed */
  onMobileMenuToggle?: () => void;
}

export default function Topbar({ onMobileMenuToggle }: TopbarProps) {
  return (
    <header
      className="
        sticky top-0 z-30 flex h-16 items-center justify-between
        border-b border-gray-200 bg-white px-4 md:px-6
      "
      role="banner"
    >
      {/* Left: mobile hamburger + breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onMobileMenuToggle}
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 transition-colors"
          aria-label="Buka menu navigasi"
        >
          <Menu size={20} />
        </button>
        <Breadcrumbs />
      </div>

      {/* Right: notifications + avatar */}
      <div className="flex items-center gap-2">
        <NotificationBell />
        <div className="mx-1 h-6 w-px bg-gray-200 hidden md:block" aria-hidden="true" />
        <AvatarDropdown />
      </div>
    </header>
  );
}
