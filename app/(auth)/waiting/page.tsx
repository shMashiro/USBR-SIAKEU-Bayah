'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from 'sonner';

export default function WaitingPage() {
  const router = useRouter();
  const { user, adminData, loading, signOut } = useAuth();

  // Redirect ke login jika belum masuk
  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [loading, user, router]);

  // Real-time listener sudah ada di useAuth (onSnapshot)
  // Redirect otomatis jika status berubah
  useEffect(() => {
    if (!adminData) return;

    if (adminData.status === 'active') {
      toast.success('Akun Anda telah disetujui!');
      router.push('/');
    } else if (adminData.status === 'inactive') {
      router.push('/suspended');
    }
  }, [adminData, router]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      toast.error('Gagal keluar. Silakan coba lagi.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-white/20 border-t-white" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="w-full max-w-md">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl">
        {/* Header Amber */}
        <div className="bg-gradient-to-r from-amber-600 to-amber-500 px-8 py-8 text-center">
          {/* Ikon Jam dengan animasi */}
          <div className="mb-4 flex items-center justify-center">
            <div className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <svg
                className="h-9 w-9 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
          </div>

          <h1 className="text-xl font-bold text-white">Menunggu Persetujuan</h1>
          <p className="mt-2 text-sm text-amber-100">
            Akun Anda sedang menunggu persetujuan admin.
          </p>
        </div>

        {/* Konten */}
        <div className="px-8 py-8">
          {/* Info Pengguna */}
          <div className="mb-6 flex items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4">
            {user.user_metadata?.avatar_url ? (
              <img
                src={user.user_metadata.avatar_url}
                alt={user.user_metadata.full_name || 'Foto profil'}
                width={48}
                height={48}
                className="rounded-full ring-2 ring-amber-400/50"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">
                {user.user_metadata?.full_name || 'Pengguna'}
              </p>
              <p className="truncate text-xs text-gray-400">{user.email}</p>
            </div>
          </div>

          {/* Status Card */}
          <div className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-5 w-5 animate-spin items-center justify-center text-amber-400" style={{ animationDuration: '3s' }}>
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-amber-300">Status: Menunggu</p>
                <p className="mt-1 text-xs text-gray-400">
                  Administrator akan meninjau dan menyetujui akun Anda.
                  Halaman ini akan otomatis diperbarui.
                </p>
              </div>
            </div>
          </div>

          {/* Tombol Keluar */}
          <button
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm font-medium text-gray-300 transition-all duration-200 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
