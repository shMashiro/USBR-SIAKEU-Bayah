import { supabase } from '@/lib/supabase/client';
import type { Semester, SemesterFormData } from '@/types';
import { generateSemesterId, formatSemesterLabel } from '@/lib/utils/semester';

export async function getSemesterList(): Promise<Semester[]> {
  const { data, error } = await supabase
    .from('semester')
    .select('*')
    .order('start_date', { ascending: false });
  if (error) throw error;
  
  return data.map((d: any) => ({
    id: d.id,
    label: d.label,
    tahunAjar: d.tahun_ajar,
    tipe: d.tipe,
    startDate: { seconds: new Date(d.start_date).getTime() / 1000 },
    endDate: { seconds: new Date(d.end_date).getTime() / 1000 },
    isActive: d.is_active,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
  })) as unknown as Semester[];
}

export async function getSemesterById(id: string): Promise<Semester | null> {
  const { data, error } = await supabase
    .from('semester')
    .select('*')
    .eq('id', id)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    label: data.label,
    tahunAjar: data.tahun_ajar,
    tipe: data.tipe,
    startDate: { seconds: new Date(data.start_date).getTime() / 1000 },
    endDate: { seconds: new Date(data.end_date).getTime() / 1000 },
    isActive: data.is_active,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
  } as unknown as Semester;
}

export async function getActiveSemester(): Promise<Semester | null> {
  const { data, error } = await supabase
    .from('semester')
    .select('*')
    .eq('is_active', true)
    .limit(1)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    label: data.label,
    tahunAjar: data.tahun_ajar,
    tipe: data.tipe,
    startDate: { seconds: new Date(data.start_date).getTime() / 1000 },
    endDate: { seconds: new Date(data.end_date).getTime() / 1000 },
    isActive: data.is_active,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
  } as unknown as Semester;
}

export async function createSemester(data: SemesterFormData): Promise<string> {
  const id = generateSemesterId(data.tahunAjar, data.tipe);
  const label = formatSemesterLabel(data.tahunAjar, data.tipe);

  const { error } = await supabase
    .from('semester')
    .insert({
      id,
      label,
      tahun_ajar: data.tahunAjar,
      tipe: data.tipe,
      start_date: data.startDate.toISOString(),
      end_date: data.endDate.toISOString(),
      is_active: false,
    });
  if (error) throw error;
  return id;
}

export async function updateSemester(
  id: string,
  data: Partial<SemesterFormData>
): Promise<void> {
  const updateData: any = {};
  if (data.startDate) updateData.start_date = data.startDate.toISOString();
  if (data.endDate) updateData.end_date = data.endDate.toISOString();
  if (data.tahunAjar) updateData.tahun_ajar = data.tahunAjar;
  if (data.tipe) updateData.tipe = data.tipe;
  if (data.tahunAjar && data.tipe) {
    updateData.label = formatSemesterLabel(data.tahunAjar, data.tipe);
  }

  const { error } = await supabase
    .from('semester')
    .update(updateData)
    .eq('id', id);
  if (error) throw error;
}

export async function setActiveSemester(id: string): Promise<void> {
  // Turn off all other active semesters
  await supabase
    .from('semester')
    .update({ is_active: false })
    .eq('is_active', true);
  
  // Activate target
  const { error } = await supabase
    .from('semester')
    .update({ is_active: true })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteSemester(id: string): Promise<void> {
  const { error } = await supabase.from('semester').delete().eq('id', id);
  if (error) throw error;
}
