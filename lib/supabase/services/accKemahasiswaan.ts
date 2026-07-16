import { supabase } from '@/lib/supabase/client';
import type { AccKemahasiswaan, AccKemahasiswaanStatus } from '@/types';

export async function getAccKemahasiswaanList(filters?: {
  status?: AccKemahasiswaanStatus;
}): Promise<AccKemahasiswaan[]> {
  let query = supabase.from('acc_kemahasiswaan').select('*');

  if (filters?.status) {
    query = query.eq('status', filters.status);
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    mahasiswaNama: d.mahasiswa_nama,
    mahasiswaNIM: d.mahasiswa_nim,
    semesterId: d.semester_id,
    semesterLabel: d.semester_label,
    tagihanId: d.tagihan_id,
    pembayaranId: d.pembayaran_id,
    status: d.status,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    disetujuiPada: d.disetujui_pada ? { seconds: new Date(d.disetujui_pada).getTime() / 1000 } : null,
    disetujuiOleh: d.disetujui_oleh,
  })) as unknown as AccKemahasiswaan[];
}

export async function approveAccKemahasiswaan(
  id: string,
  adminId: string
): Promise<void> {
  const { error } = await supabase
    .from('acc_kemahasiswaan')
    .update({
      status: 'disetujui',
      disetujui_pada: new Date().toISOString(),
      disetujui_oleh: adminId,
    })
    .eq('id', id);

  if (error) throw error;
}
