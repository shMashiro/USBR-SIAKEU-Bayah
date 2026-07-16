import { supabase } from '@/lib/supabase/client';
import type { NotifikasiTipe } from '@/types';

export async function createNotification(
  adminId: string,
  judul: string,
  pesan: string,
  tipe: NotifikasiTipe,
  href?: string
): Promise<string> {
  const { data, error } = await supabase
    .from('notifikasi')
    .insert({
      admin_id: adminId,
      judul,
      pesan,
      tipe,
      is_read: false,
      related_id: href || null,
    })
    .select('id')
    .single();

  if (error) throw error;
  return data.id;
}
