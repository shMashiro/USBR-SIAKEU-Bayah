import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      throw error || new Error('User tidak ditemukan');
    }

    return NextResponse.json({
      valid: true,
      uid: user.id,
      email: user.email || null,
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
