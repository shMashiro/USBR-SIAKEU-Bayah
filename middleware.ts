import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login', '/waiting', '/suspended', '/_next', '/favicon.ico', '/api/backup/auto'];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname.startsWith(path));
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  // Izinkan akses ke path publik tanpa autentikasi
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Periksa cookie sesi atau header Authorization
  const sessionCookie = request.cookies.get('__session')?.value;
  const authHeader = request.headers.get('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  const token = sessionCookie || bearerToken;

  if (!token) {
    // Tidak ada token — redirect ke halaman login
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Token ditemukan — lanjutkan request
  // Verifikasi penuh dilakukan di sisi server (API routes)
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
