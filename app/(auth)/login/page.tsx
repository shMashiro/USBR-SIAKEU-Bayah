'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { toast } from 'sonner';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const redirectPath = searchParams.get('redirect') || '/';

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Email dan password wajib diisi');
      return;
    }

    setIsLoading(true);

    try {
      const { data: { session }, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (session?.user) {
        // Check admin status
        const { data: adminSnap, error: dbError } = await supabase
          .from('admins')
          .select('*')
          .eq('id', session.user.id)
          .single();

        if (dbError && dbError.code === 'PGRST116') {
          // No rows found -> New user, insert them as waiting
          await supabase.from('admins').insert({
            id: session.user.id,
            nama: session.user.user_metadata?.full_name || email.split('@')[0],
            email: session.user.email || email,
            status: 'waiting',
          });
          toast.info('Akun berhasil dibuat! Menunggu persetujuan admin.');
          router.push('/waiting');
        } else if (adminSnap) {
          switch (adminSnap.status) {
            case 'active':
              toast.success('Berhasil masuk!');
              router.push(redirectPath);
              break;
            case 'waiting':
              toast.info('Akun Anda masih menunggu persetujuan.');
              router.push('/waiting');
              break;
            case 'inactive':
              toast.error('Akun Anda telah dinonaktifkan.');
              router.push('/suspended');
              break;
            default:
              router.push('/waiting');
          }
        } else {
          // Fallback if no admin data and dbError is not PGRST116
          toast.info('Akun Anda masih menunggu persetujuan.');
          router.push('/waiting');
        }
      }
    } catch (error: any) {
      console.error('Gagal masuk:', error);
      toast.error(error.message || 'Terjadi kesalahan saat proses masuk. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      {/* Kartu Login dengan efek glassmorphism */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl">
        {/* Header dengan gradasi */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a8e] px-8 py-8 text-center">
          {/* Logo & Branding */}
          <div className="mb-3 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
              <svg
                className="h-9 w-9 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white">SIAKEU</h1>
          <p className="mt-1 text-sm font-medium text-blue-200">Sistem Informasi Keuangan</p>
          <div className="mx-auto mt-4 h-px w-16 bg-white/25" />
          <p className="mt-4 text-xs leading-relaxed text-blue-100/80">
            Sistem manajemen keuangan terpadu untuk
            <br />
            USBR Kampus Bayah, Lebak, Banten
          </p>
        </div>

        {/* Area Konten Login */}
        <div className="px-8 py-8">
          <div className="mb-6 text-center">
            <h2 className="text-lg font-semibold text-white">Masuk ke Akun Anda</h2>
            <p className="mt-1 text-sm text-gray-400">
              Gunakan email & password admin Anda
            </p>
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-300 mb-1.5">
                Alamat Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bayah.ac.id"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-300 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#1e3a5f] shadow-lg transition-all duration-200 hover:bg-gray-50 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-transparent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <svg
                    className="h-5 w-5 animate-spin text-[#1e3a5f]"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>Sedang memproses...</span>
                </>
              ) : (
                <span>Masuk Sekarang</span>
              )}
            </button>
          </form>

          {/* Informasi tambahan */}
          <p className="mt-6 text-center text-xs text-gray-500">
            Dengan masuk, Anda menyetujui penggunaan sistem ini sesuai dengan
            <br />
            kebijakan USBR Kampus Bayah.
          </p>
        </div>
      </div>

      {/* Footer */}
      <p className="mt-6 text-center text-xs text-gray-500/60">
        &copy; {new Date().getFullYear()} USBR Kampus Bayah. Hak cipta dilindungi.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="w-full max-w-md p-8 text-center text-white bg-white/5 rounded-2xl border border-white/10 shadow-2xl backdrop-blur-xl">
        <div className="flex justify-center mb-4">
          <svg className="h-10 w-10 animate-spin text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
        <p className="text-sm font-medium">Memuat halaman masuk...</p>
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
