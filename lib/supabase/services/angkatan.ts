import { supabase } from '@/lib/supabase/client';
import type { Angkatan, AngkatanFormData } from '@/types';

export async function getAngkatanList(): Promise<Angkatan[]> {
  const { data, error } = await supabase
    .from('angkatan')
    .select('*')
    .order('tahun_masuk', { ascending: false });
  if (error) throw error;
  
  return data.map((d: any) => ({
    id: d.id,
    namaAngkatan: d.nama_angkatan,
    tahunMasuk: d.tahun_masuk,
    biaya: d.biaya,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(d.updated_at).getTime() / 1000 },
  })) as unknown as Angkatan[];
}

export async function getAngkatanById(id: string): Promise<Angkatan | null> {
  const { data, error } = await supabase
    .from('angkatan')
    .select('*')
    .eq('id', id)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    namaAngkatan: data.nama_angkatan,
    tahunMasuk: data.tahun_masuk,
    biaya: data.biaya,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(data.updated_at).getTime() / 1000 },
  } as unknown as Angkatan;
}

export async function createAngkatan(data: AngkatanFormData): Promise<string> {
  const { error } = await supabase
    .from('angkatan')
    .insert({
      id: data.id,
      nama_angkatan: data.namaAngkatan,
      tahun_masuk: data.tahunMasuk,
      biaya: data.biaya,
    });
  if (error) throw error;
  return data.id;
}

export async function updateAngkatan(
  id: string,
  data: Partial<AngkatanFormData>
): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  if (data.namaAngkatan) updateData.nama_angkatan = data.namaAngkatan;
  if (data.tahunMasuk) updateData.tahun_masuk = data.tahunMasuk;
  if (data.biaya) updateData.biaya = data.biaya;

  const { error } = await supabase
    .from('angkatan')
    .update(updateData)
    .eq('id', id);
  if (error) throw error;
}

export async function deleteAngkatan(id: string): Promise<void> {
  const { error } = await supabase.from('angkatan').delete().eq('id', id);
  if (error) throw error;
}
