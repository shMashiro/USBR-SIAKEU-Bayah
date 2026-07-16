import { supabase } from '@/lib/supabase/client';
import type { Mahasiswa, MahasiswaFormData } from '@/types';
import { generateTagihanAwal, generateTagihanKonversi } from './billing';
import { updateDashboardStats } from './dashboard';

export async function getMahasiswaList(filters?: {
  angkatanId?: string;
  status?: string;
  search?: string;
}): Promise<Mahasiswa[]> {
  let query = supabase.from('mahasiswa').select('*');
  
  if (filters?.angkatanId) {
    query = query.eq('angkatan_id', filters.angkatanId);
  }
  if (filters?.status) {
    query = query.eq('status_mahasiswa', filters.status);
  }
  
  // Sort by name inside DB
  query = query.order('nama', { ascending: true });

  const { data, error } = await query;
  if (error) throw error;
  
  let results = data.map((d: any) => ({
    id: d.id,
    nim: d.nim,
    nama: d.nama,
    prodi: d.prodi,
    angkatanId: d.angkatan_id,
    statusMahasiswa: d.status_mahasiswa,
    isPindahan: d.is_pindahan,
    konversiTotal: d.konversi_total,
    konversiDibayar: d.konversi_dibayar,
    jurusanId: d.jurusan_id,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(d.updated_at).getTime() / 1000 },
  })) as unknown as Mahasiswa[];

  if (filters?.search) {
    const s = filters.search.toLowerCase();
    results = results.filter(
      (m) =>
        m.nama.toLowerCase().includes(s) ||
        m.nim.toLowerCase().includes(s)
    );
  }

  return results;
}

export async function getMahasiswaById(id: string): Promise<Mahasiswa | null> {
  const { data, error } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('id', id)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    nim: data.nim,
    nama: data.nama,
    prodi: data.prodi,
    angkatanId: data.angkatan_id,
    statusMahasiswa: data.status_mahasiswa,
    isPindahan: data.is_pindahan,
    konversiTotal: data.konversi_total,
    konversiDibayar: data.konversi_dibayar,
    jurusanId: data.jurusan_id,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(data.updated_at).getTime() / 1000 },
  } as unknown as Mahasiswa;
}

export async function getMahasiswaByNIM(nim: string): Promise<Mahasiswa | null> {
  const { data, error } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('nim', nim)
    .limit(1)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    nim: data.nim,
    nama: data.nama,
    prodi: data.prodi,
    angkatanId: data.angkatan_id,
    statusMahasiswa: data.status_mahasiswa,
    isPindahan: data.is_pindahan,
    konversiTotal: data.konversi_total,
    konversiDibayar: data.konversi_dibayar,
    jurusanId: data.jurusan_id,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(data.updated_at).getTime() / 1000 },
  } as unknown as Mahasiswa;
}

export async function createMahasiswa(data: MahasiswaFormData): Promise<string> {
  const existing = await getMahasiswaByNIM(data.nim);
  if (existing) throw new Error(`NIM ${data.nim} sudah terdaftar`);

  const { data: inserted, error } = await supabase
    .from('mahasiswa')
    .insert({
      nim: data.nim,
      nama: data.nama,
      prodi: data.prodi,
      angkatan_id: data.angkatanId,
      status_mahasiswa: data.statusMahasiswa,
      is_pindahan: data.isPindahan,
      konversi_total: data.konversiTotal || null,
      konversi_dibayar: data.isPindahan ? 0 : null,
      jurusan_id: data.jurusanId || null,
    })
    .select('id')
    .single();

  if (error) throw error;
  
  const mhsId = inserted.id;

  try {
    await generateTagihanAwal(mhsId);
    if (data.isPindahan && data.konversiTotal && data.konversiTotal > 0) {
      await generateTagihanKonversi(mhsId, data.konversiTotal);
    }
  } catch (err) {
    console.error('Failed to auto-generate tagihan:', err);
  }

  updateDashboardStats().catch(console.error);

  return mhsId;
}

export async function updateMahasiswa(
  id: string,
  data: Partial<MahasiswaFormData>
): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  if (data.nim) updateData.nim = data.nim;
  if (data.nama) updateData.nama = data.nama;
  if (data.prodi) updateData.prodi = data.prodi;
  if (data.angkatanId) updateData.angkatan_id = data.angkatanId;
  if (data.statusMahasiswa) updateData.status_mahasiswa = data.statusMahasiswa;
  if (data.isPindahan !== undefined) updateData.is_pindahan = data.isPindahan;
  if (data.konversiTotal !== undefined) updateData.konversi_total = data.konversiTotal;
  if (data.jurusanId !== undefined) updateData.jurusan_id = data.jurusanId;

  const { error } = await supabase
    .from('mahasiswa')
    .update(updateData)
    .eq('id', id);
  if (error) throw error;
}

export async function deleteMahasiswa(id: string): Promise<void> {
  const { error } = await supabase.from('mahasiswa').delete().eq('id', id);
  if (error) throw error;
  updateDashboardStats().catch(console.error);
}

export async function countMahasiswaAktif(): Promise<number> {
  const { count, error } = await supabase
    .from('mahasiswa')
    .select('*', { count: 'exact', head: true })
    .eq('status_mahasiswa', 'aktif');
  if (error) throw error;
  return count || 0;
}
