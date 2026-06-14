'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase/client';
import { toast } from 'sonner';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);

  const redirectPath = searchParams.get('redirect') || '/';

  const setSessionCookie = (token: string) => {
    const isProduction = window.location.protocol === 'https:';
    const cookieOptions = [
      `__session=${token}`,
      'path=/',
      'SameSite=Lax',
      `max-age=${60 * 60 * 24 * 7}`, // 7 hari
    ];
    if (isProduction) {
      cookieOptions.push('Secure');
    }
    document.cookie = cookieOptions.join('; ');
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Dapatkan ID token dan simpan sebagai cookie
      const idToken = await user.getIdToken();
      setSessionCookie(idToken);

      // Periksa apakah pengguna sudah terdaftar di koleksi admins
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);

      if (!adminSnap.exists()) {
        // Pengguna baru — buat dokumen admin dengan status 'waiting'
        await setDoc(adminRef, {
          uid: user.uid,
          nama: user.displayName || 'Pengguna Baru',
          email: user.email || '',
          status: 'waiting',
          qrCodeUrl: null,
          notifikasiSettings: {
            waitingList: true,
            pembayaranBaru: true,
            pembatalanPembayaran: true,
          },
          createdAt: serverTimestamp(),
          approvedAt: null,
        });

        toast.info('Akun berhasil dibuat! Menunggu persetujuan admin.');
        router.push('/waiting');
        return;
      }

      // Pengguna sudah ada — periksa status
      const adminData = adminSnap.data();
      const status = adminData?.status as string;

      switch (status) {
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
          toast.error('Status akun tidak dikenali.');
          router.push('/waiting');
      }
    } catch (error: unknown) {
      const firebaseError = error as { code?: string; message?: string };

      if (firebaseError.code === 'auth/popup-closed-by-user') {
        toast.info('Proses masuk dibatalkan.');
      } else if (firebaseError.code === 'auth/cancelled-popup-request') {
        // Abaikan — terjadi saat popup duplikat
      } else {
        console.error('Gagal masuk:', error);
        toast.error(
          firebaseError.message || 'Terjadi kesalahan saat proses masuk. Silakan coba lagi.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      {/* Kartu Login dengan efek glassmorphism */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl">
        {/* Header dengan gradasi */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a8e] px-8 py-10 text-center">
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
              Gunakan akun Google untuk melanjutkan
            </p>
          </div>

          {/* Tombol Masuk dengan Google */}
          <button
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="group relative flex w-full items-center justify-center gap-3 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-gray-700 shadow-lg transition-all duration-200 hover:bg-gray-50 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-transparent disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <svg
                  className="h-5 w-5 animate-spin text-gray-500"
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
              <>
                {/* Ikon Google */}
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                <span>Masuk dengan Google</span>
              </>
            )}
          </button>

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
