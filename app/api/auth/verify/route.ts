import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token } = body as { token?: string };

    if (!token) {
      return NextResponse.json(
        { valid: false, error: 'Token tidak diberikan' },
        { status: 400 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(token);

    return NextResponse.json({
      valid: true,
      uid: decodedToken.uid,
      email: decodedToken.email || null,
    });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : 'Verifikasi token gagal';

    console.error('Verifikasi token gagal:', errorMessage);

    return NextResponse.json(
      { valid: false, error: errorMessage },
      { status: 401 }
    );
  }
}
