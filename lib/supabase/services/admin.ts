import { supabase } from '@/lib/supabase/client';
import type { Admin } from '@/types';

export async function getAdminList(): Promise<Admin[]> {
  const { data, error } = await supabase
    .from('admins')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  // Map Supabase snake_case to our camelCase Admin type
  return data.map((d: any) => ({
    uid: d.id,
    nama: d.nama,
    email: d.email,
    status: d.status,
    photoURL: d.photo_url,
    qrCodeUrl: d.qr_code_url,
    notifikasiSettings: d.notifikasi_settings,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    approvedAt: d.approved_at ? { seconds: new Date(d.approved_at).getTime() / 1000 } : null,
  })) as unknown as Admin[];
}

export async function getWaitingAdmins(): Promise<Admin[]> {
  const { data, error } = await supabase
    .from('admins')
    .select('*')
    .eq('status', 'waiting')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map((d: any) => ({
    uid: d.id,
    nama: d.nama,
    email: d.email,
    status: d.status,
    photoURL: d.photo_url,
    qrCodeUrl: d.qr_code_url,
    notifikasiSettings: d.notifikasi_settings,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    approvedAt: null,
  })) as unknown as Admin[];
}

export async function approveAdmin(uid: string): Promise<void> {
  const { error } = await supabase
    .from('admins')
    .update({ status: 'active', approved_at: new Date().toISOString() })
    .eq('id', uid);
  if (error) throw error;
}

export async function deactivateAdmin(uid: string): Promise<void> {
  const { error } = await supabase
    .from('admins')
    .update({ status: 'inactive' })
    .eq('id', uid);
  if (error) throw error;
}

export async function reactivateAdmin(uid: string): Promise<void> {
  const { error } = await supabase
    .from('admins')
    .update({ status: 'active' })
    .eq('id', uid);
  if (error) throw error;
}

export async function updateAdminProfile(
  uid: string,
  data: { nama?: string; photoURL?: string | null }
): Promise<void> {
  const updateData: any = {};
  if (data.nama !== undefined) updateData.nama = data.nama;
  if (data.photoURL !== undefined) updateData.photo_url = data.photoURL;
  const { error } = await supabase
    .from('admins')
    .update(updateData)
    .eq('id', uid);
  if (error) throw error;
}
