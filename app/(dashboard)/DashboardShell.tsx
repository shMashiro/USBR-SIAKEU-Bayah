'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import Topbar from '@/components/layout/Topbar';

/**
 * Client-side shell that assembles Sidebar + Topbar + content area.
 * Handles mobile sidebar state and the client-side auth guard.
 */
export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, adminData, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login');
      } else if (!adminData || adminData.status !== 'active') {
        if (adminData?.status === 'waiting') {
          router.push('/waiting');
        } else if (adminData?.status === 'inactive') {
          router.push('/suspended');
        } else {
          router.push('/login');
        }
      }
    }
  }, [user, adminData, loading, router]);

  /* ---- Loading state / Redirecting state ---- */
  if (loading || !user || !adminData || adminData.status !== 'active') {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#f8fafc]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#1e3a5f] border-t-transparent" />
          <p className="text-sm text-[#6b7280]">Memuat...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f8fafc]">
      {/* Sidebar */}
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      {/* Main area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <Topbar onMobileMenuToggle={() => setMobileOpen((p) => !p)} />

        <main
          className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8"
          id="main-content"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
