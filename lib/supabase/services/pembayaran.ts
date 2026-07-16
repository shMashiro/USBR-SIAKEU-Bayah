import { supabase } from '@/lib/supabase/client';
import type { Pembayaran, PembayaranItem, Tagihan, PaymentWizardData } from '@/types';
import { generateNotaId } from '@/lib/utils/notaId';
import { getActiveSemester } from './semester';
import { createNotification } from './notifikasi';
import { recalculateTagihanStatus, checkKmsHoldsForSemester } from './billing';
import { updateDashboardStats } from './dashboard';

// ============================================================
// Tagihan
// ============================================================

export async function getTagihanByMahasiswa(
  mahasiswaId: string,
  semesterId?: string
): Promise<Tagihan[]> {
  let query = supabase
    .from('tagihan')
    .select('*')
    .eq('mahasiswa_id', mahasiswaId);

  if (semesterId) {
    query = query.eq('semester_id', semesterId);
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    semesterId: d.semester_id,
    jenisPembayaran: d.jenis_pembayaran,
    label: d.label,
    nominal: d.nominal,
    sksJumlah: d.sks_jumlah,
    status: d.status,
    totalDibayar: d.total_dibayar,
    cicilanKe: d.cicilan_ke,
    maxCicilan: d.max_cicilan,
    jenisBiayaId: d.jenis_biaya_id,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(d.updated_at).getTime() / 1000 },
  })) as unknown as Tagihan[];
}

export async function getUnpaidTagihan(mahasiswaId: string): Promise<Tagihan[]> {
  const { data, error } = await supabase
    .from('tagihan')
    .select('*')
    .eq('mahasiswa_id', mahasiswaId)
    .in('status', ['belum_bayar', 'cicilan']);

  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    semesterId: d.semester_id,
    jenisPembayaran: d.jenis_pembayaran,
    label: d.label,
    nominal: d.nominal,
    sksJumlah: d.sks_jumlah,
    status: d.status,
    totalDibayar: d.total_dibayar,
    cicilanKe: d.cicilan_ke,
    maxCicilan: d.max_cicilan,
    jenisBiayaId: d.jenis_biaya_id,
  })) as unknown as Tagihan[];
}

export async function getAllUnpaidTagihan(): Promise<Tagihan[]> {
  const { data, error } = await supabase
    .from('tagihan')
    .select('*')
    .in('status', ['belum_bayar', 'cicilan']);

  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    semesterId: d.semester_id,
    jenisPembayaran: d.jenis_pembayaran,
    label: d.label,
    nominal: d.nominal,
    sksJumlah: d.sks_jumlah,
    status: d.status,
    totalDibayar: d.total_dibayar,
    cicilanKe: d.cicilan_ke,
    maxCicilan: d.max_cicilan,
    jenisBiayaId: d.jenis_biaya_id,
  })) as unknown as Tagihan[];
}

export async function createTagihan(data: Omit<Tagihan, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const { data: inserted, error } = await supabase
    .from('tagihan')
    .insert({
      mahasiswa_id: data.mahasiswaId,
      semester_id: data.semesterId,
      jenis_pembayaran: data.jenisPembayaran,
      label: data.label,
      nominal: data.nominal,
      sks_jumlah: data.sksJumlah,
      status: data.status,
      total_dibayar: data.totalDibayar,
      cicilan_ke: data.cicilanKe,
      max_cicilan: data.maxCicilan,
      jenis_biaya_id: data.jenisBiayaId,
    })
    .select('id')
    .single();

  if (error) throw error;
  return inserted.id;
}

// ============================================================
// Pembayaran
// ============================================================

export async function getPembayaranList(filters?: {
  mahasiswaId?: string;
  semesterId?: string;
  status?: string;
  limitCount?: number;
}): Promise<Pembayaran[]> {
  let query = supabase.from('pembayaran').select(`
    *,
    pembayaran_item (*)
  `);

  if (filters?.mahasiswaId) {
    query = query.eq('mahasiswa_id', filters.mahasiswaId);
  }

  if (filters?.status) {
    query = query.eq('status', filters.status);
  }

  query = query.order('created_at', { ascending: false });

  if (filters?.limitCount) {
    query = query.limit(filters.limitCount);
  } else {
    query = query.limit(50);
  }

  const { data, error } = await query;
  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    notaId: d.nota_id,
    mahasiswaId: d.mahasiswa_id,
    mahasiswaNama: d.mahasiswa_nama,
    mahasiswaNIM: d.mahasiswa_nim,
    semesterId: d.semester_id,
    adminId: d.admin_id,
    adminNama: d.admin_nama,
    tanggalInput: { seconds: new Date(d.tanggal_input).getTime() / 1000 },
    items: d.pembayaran_item.map((i: any) => ({
      tagihanId: i.tagihan_id,
      jenisPembayaran: i.jenis_pembayaran,
      label: i.label,
      nominal: i.nominal,
    })),
    totalNominal: d.total_nominal,
    catatan: d.catatan,
    status: d.status,
    alasanPembatalan: d.alasan_pembatalan,
    dibatalkanPada: d.dibatalkan_pada ? { seconds: new Date(d.dibatalkan_pada).getTime() / 1000 } : null,
    dibatalkanOleh: d.dibatalkan_oleh,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
  })) as unknown as Pembayaran[];
}

export async function getPembayaranById(id: string): Promise<Pembayaran | null> {
  const { data, error } = await supabase
    .from('pembayaran')
    .select(`
      *,
      pembayaran_item (*)
    `)
    .eq('id', id)
    .single();

  if (error || !data) return null;

  return {
    id: data.id,
    notaId: data.nota_id,
    mahasiswaId: data.mahasiswa_id,
    mahasiswaNama: data.mahasiswa_nama,
    mahasiswaNIM: data.mahasiswa_nim,
    semesterId: data.semester_id,
    adminId: data.admin_id,
    adminNama: data.admin_nama,
    tanggalInput: { seconds: new Date(data.tanggal_input).getTime() / 1000 },
    items: data.pembayaran_item.map((i: any) => ({
      tagihanId: i.tagihan_id,
      jenisPembayaran: i.jenis_pembayaran,
      label: i.label,
      nominal: i.nominal,
    })),
    totalNominal: data.total_nominal,
    catatan: data.catatan,
    status: data.status,
    alasanPembatalan: data.alasan_pembatalan,
    dibatalkanPada: data.dibatalkan_pada ? { seconds: new Date(data.dibatalkan_pada).getTime() / 1000 } : null,
    dibatalkanOleh: data.dibatalkan_oleh,
    createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
  } as unknown as Pembayaran;
}

async function getNextNotaCounter(): Promise<number> {
  const { data, error } = await supabase
    .from('nota_counter')
    .select('count')
    .eq('id', 1)
    .single();

  const current = data?.count || 0;
  const next = current + 1;

  await supabase
    .from('nota_counter')
    .update({ count: next })
    .eq('id', 1);

  return next;
}

export async function createPembayaran(
  wizardData: PaymentWizardData,
  admin: { uid: string; nama: string },
  mahasiswaData: { nama: string; nim: string }
): Promise<string> {
  const counter = await getNextNotaCounter();

  // Get tagihan details for items
  const items: PembayaranItem[] = [];
  let totalNominal = 0;

  for (const sel of wizardData.selectedTagihan) {
    const { data: tagihan } = await supabase
      .from('tagihan')
      .select('*')
      .eq('id', sel.tagihanId)
      .single();

    if (tagihan) {
      items.push({
        tagihanId: sel.tagihanId,
        jenisPembayaran: tagihan.jenis_pembayaran,
        label: tagihan.label,
        nominal: sel.nominal,
      });
      totalNominal += sel.nominal;
    }
  }

  const jenisList = items.map((i) => i.jenisPembayaran);
  const notaId = generateNotaId(jenisList, wizardData.tanggalInput, counter);

  // Insert pembayaran
  const { data: insertedPem, error: pemError } = await supabase
    .from('pembayaran')
    .insert({
      nota_id: notaId,
      mahasiswa_id: wizardData.mahasiswaId,
      mahasiswa_nama: mahasiswaData.nama,
      mahasiswa_nim: mahasiswaData.nim,
      semester_id: null,
      admin_id: admin.uid,
      admin_nama: admin.nama,
      tanggal_input: wizardData.tanggalInput.toISOString(),
      total_nominal: totalNominal,
      catatan: wizardData.catatan || null,
      status: 'aktif',
    })
    .select('id')
    .single();

  if (pemError) throw pemError;
  const pembayaranId = insertedPem.id;

  // Insert pembayaran items
  for (const item of items) {
    await supabase.from('pembayaran_item').insert({
      pembayaran_id: pembayaranId,
      tagihan_id: item.tagihanId,
      jenis_pembayaran: item.jenisPembayaran,
      label: item.label,
      nominal: item.nominal,
    });
  }

  // Insert tagihan payment items
  for (const sel of wizardData.selectedTagihan) {
    await supabase.from('tagihan_payment_item').insert({
      tagihan_id: sel.tagihanId,
      pembayaran_id: pembayaranId,
      nominal: sel.nominal,
    });
  }

  // Get active semester once for ACC Kemahasiswaan check
  const activeSemester = await getActiveSemester();
  let accCreatedForSemesterLabel: string | null = null;

  // Recalculate status and trigger KMS hold / ACC hooks
  for (const sel of wizardData.selectedTagihan) {
    const { data: tData } = await supabase
      .from('tagihan')
      .select('*')
      .eq('id', sel.tagihanId)
      .single();

    if (tData) {
      const { status: newStatus } = await recalculateTagihanStatus(sel.tagihanId);

      // ACC Kemahasiswaan: auto-create when REG becomes lunas AND there is an active hold
      if (
        tData.jenis_pembayaran === 'REG' &&
        newStatus === 'lunas' &&
        tData.semester_id
      ) {
        // Check if there is an active hold for this student and semester
        const kmsHold = await checkKmsHoldsForSemester(wizardData.mahasiswaId, tData.semester_id);
        if (kmsHold && kmsHold.status === 'open') {
          // Check for existing entry to avoid duplicates
          const { data: existingSnap } = await supabase
            .from('acc_kemahasiswaan')
            .select('id')
            .eq('mahasiswa_id', wizardData.mahasiswaId)
            .eq('semester_id', tData.semester_id);

          if (!existingSnap || existingSnap.length === 0) {
            await supabase.from('acc_kemahasiswaan').insert({
              mahasiswa_id: wizardData.mahasiswaId,
              mahasiswa_nama: mahasiswaData.nama,
              mahasiswa_nim: mahasiswaData.nim,
              semester_id: tData.semester_id,
              semester_label: activeSemester?.label || 'Semester Aktif',
              tagihan_id: sel.tagihanId,
              pembayaran_id: pembayaranId,
              status: 'menunggu',
            });
            accCreatedForSemesterLabel = activeSemester?.label || 'Semester Aktif';
          }
        }
      }
    }
  }

  if (accCreatedForSemesterLabel) {
    try {
      await createNotification(
        'all',
        'ACC Kemahasiswaan Baru',
        `${mahasiswaData.nama} (${mahasiswaData.nim}) menunggu approval SIAKAD untuk ${accCreatedForSemesterLabel}`,
        'pembayaran_baru',
        '/acc-kemahasiswaan'
      );
    } catch (notifErr) {
      console.error('Failed to send ACC notification:', notifErr);
    }
  }

  updateDashboardStats().catch(console.error);

  return pembayaranId;
}

export async function cancelPembayaran(
  pembayaranId: string,
  alasan: string,
  adminId: string
): Promise<void> {
  // Mark pembayaran as cancelled
  const { error: cancelError } = await supabase
    .from('pembayaran')
    .update({
      status: 'dibatalkan',
      alasan_pembatalan: alasan,
      dibatalkan_pada: new Date().toISOString(),
      dibatalkan_oleh: adminId,
    })
    .eq('id', pembayaranId);

  if (cancelError) throw cancelError;

  // Get items to recalculate tagihan later
  const { data: items, error: getItemsError } = await supabase
    .from('tagihan_payment_item')
    .select('tagihan_id')
    .eq('pembayaran_id', pembayaranId);

  if (getItemsError) throw getItemsError;

  // Delete tagihan_payment_item entries
  const { error: deleteError } = await supabase
    .from('tagihan_payment_item')
    .delete()
    .eq('pembayaran_id', pembayaranId);

  if (deleteError) throw deleteError;

  // Recalculate status for all affected tagihans
  if (items) {
    for (const item of items) {
      await recalculateTagihanStatus(item.tagihan_id);
    }
  }

  updateDashboardStats().catch(console.error);
}
