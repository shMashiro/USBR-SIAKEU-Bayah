import { supabase } from '@/lib/supabase/client';
import type { Tagihan, Mahasiswa, JenisBiaya, KmsHold, TagihanPaymentItem, PaymentType } from '@/types';
import { createNotification } from './notifikasi';
import { updateDashboardStats } from './dashboard';

export async function recalculateTagihanStatus(
  tagihanId: string
): Promise<{ status: string; totalDibayar: number }> {
  // Query all payment items for this tagihan
  const { data: items, error: itemsError } = await supabase
    .from('tagihan_payment_item')
    .select('nominal')
    .eq('tagihan_id', tagihanId);

  if (itemsError) throw itemsError;

  const totalDibayar = items.reduce((acc, curr) => acc + curr.nominal, 0);

  // Get the tagihan document to know the required nominal
  const { data: tagihan, error: tagihanError } = await supabase
    .from('tagihan')
    .select('nominal')
    .eq('id', tagihanId)
    .single();

  if (tagihanError || !tagihan) {
    throw new Error(`Tagihan ${tagihanId} tidak ditemukan`);
  }

  let status: 'belum_bayar' | 'cicilan' | 'lunas' = 'belum_bayar';
  if (totalDibayar >= tagihan.nominal) {
    status = 'lunas';
  } else if (totalDibayar > 0) {
    status = 'cicilan';
  }

  const { error: updateError } = await supabase
    .from('tagihan')
    .update({
      total_dibayar: totalDibayar,
      status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', tagihanId);

  if (updateError) throw updateError;

  return { status, totalDibayar };
}

export async function getTarif(
  jenisBiayaId: string,
  angkatanId: string,
  jurusanId?: string | null
): Promise<number> {
  if (jenisBiayaId === 'BIMBINGAN_1' || jenisBiayaId === 'BIMBINGAN_2') {
    console.warn(`Tarif untuk ${jenisBiayaId} belum dikonfirmasi. Returning 0.`);
    return 0;
  }

  const { data, error } = await supabase
    .from('tarif_biaya')
    .select('*')
    .eq('jenis_biaya_id', jenisBiayaId)
    .eq('angkatan_id', angkatanId);

  if (error || !data || data.length === 0) {
    return 0;
  }

  // 1. Look for specific jurusan match
  if (jurusanId) {
    const specificTarif = data.find((t: any) => t.jurusan_id === jurusanId);
    if (specificTarif) return specificTarif.nominal;
  }

  // 2. Look for default match (jurusanId is null)
  const defaultTarif = data.find((t: any) => t.jurusan_id === null);
  if (defaultTarif) return defaultTarif.nominal;

  return 0;
}

export async function generateTagihanAwal(mahasiswaId: string): Promise<void> {
  // Get Mahasiswa
  const { data: mhs, error: mhsError } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('id', mahasiswaId)
    .single();

  if (mhsError || !mhs) throw new Error('Mahasiswa tidak ditemukan');

  // Find all jenis_biaya with kategori = 'one_time_awal'
  const { data: jenisBiayaList, error: jbError } = await supabase
    .from('jenis_biaya')
    .select('*')
    .eq('kategori', 'one_time_awal');

  if (jbError) throw jbError;

  let createdCount = 0;

  for (const jb of jenisBiayaList) {
    // Check if bill already exists
    const { data: tSnap, error: tError } = await supabase
      .from('tagihan')
      .select('id')
      .eq('mahasiswa_id', mahasiswaId)
      .eq('jenis_biaya_id', jb.id);

    if (tError) continue;
    if (tSnap && tSnap.length > 0) continue;

    // Get matching tariff
    const nominal = await getTarif(jb.id, mhs.angkatan_id, mhs.jurusan_id);
    if (nominal <= 0) continue;

    const { error: insertError } = await supabase
      .from('tagihan')
      .insert({
        mahasiswa_id: mahasiswaId,
        semester_id: null,
        jenis_pembayaran: jb.id as PaymentType,
        label: jb.nama,
        nominal,
        sks_jumlah: null,
        status: 'belum_bayar',
        total_dibayar: 0,
        cicilan_ke: 0,
        max_cicilan: 1,
        jenis_biaya_id: jb.id,
      });

    if (!insertError) {
      createdCount++;
    }
  }

  if (createdCount > 0) {
    updateDashboardStats().catch(console.error);
  }
}

export async function generateTagihanForSemester(
  mahasiswaId: string,
  semesterId: string
): Promise<void> {
  const { data: mhs, error: mhsError } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('id', mahasiswaId)
    .single();

  if (mhsError || !mhs) throw new Error('Mahasiswa tidak ditemukan');

  const { data: sem, error: semError } = await supabase
    .from('semester')
    .select('*')
    .eq('id', semesterId)
    .single();

  if (semError || !sem) throw new Error('Semester tidak ditemukan');

  // Find all jenis_biaya with kategori = 'per_semester'
  const { data: jenisBiayaList, error: jbError } = await supabase
    .from('jenis_biaya')
    .select('*')
    .eq('kategori', 'per_semester');

  if (jbError) throw jbError;

  let createdCount = 0;

  for (const jb of jenisBiayaList) {
    // Check if bill already exists for this semester
    const { data: tSnap, error: tError } = await supabase
      .from('tagihan')
      .select('id')
      .eq('mahasiswa_id', mahasiswaId)
      .eq('semester_id', semesterId)
      .eq('jenis_biaya_id', jb.id);

    if (tError) continue;
    if (tSnap && tSnap.length > 0) continue;

    // Get matching tariff
    const nominal = await getTarif(jb.id, mhs.angkatan_id, mhs.jurusan_id);
    if (nominal <= 0) continue;

    const { error: insertError } = await supabase
      .from('tagihan')
      .insert({
        mahasiswa_id: mahasiswaId,
        semester_id: semesterId,
        jenis_pembayaran: jb.id as PaymentType,
        label: `${jb.nama} - ${sem.label}`,
        nominal,
        sks_jumlah: null,
        status: 'belum_bayar',
        total_dibayar: 0,
        cicilan_ke: 0,
        max_cicilan: jb.id === 'SPP' ? 5 : 1,
        jenis_biaya_id: jb.id,
      });

    if (!insertError) {
      createdCount++;
    }
  }

  // Create KMS Hold document for the semester
  const { data: holdSnap, error: holdError } = await supabase
    .from('kms_hold')
    .select('id')
    .eq('mahasiswa_id', mahasiswaId)
    .eq('semester_id', semesterId);

  if (!holdError && (!holdSnap || holdSnap.length === 0)) {
    const { error: insertHoldError } = await supabase
      .from('kms_hold')
      .insert({
        mahasiswa_id: mahasiswaId,
        semester_id: semesterId,
        status: 'open',
      });

    if (!insertHoldError) {
      createdCount++;
    }
  }

  if (createdCount > 0) {
    updateDashboardStats().catch(console.error);
  }
}

export async function generateTagihanMilestone(
  mahasiswaId: string,
  jenisBiayaId: string
): Promise<void> {
  const { data: mhs, error: mhsError } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('id', mahasiswaId)
    .single();

  if (mhsError || !mhs) throw new Error('Mahasiswa tidak ditemukan');

  const { data: jb, error: jbError } = await supabase
    .from('jenis_biaya')
    .select('*')
    .eq('id', jenisBiayaId)
    .single();

  if (jbError || !jb) throw new Error('Jenis biaya tidak ditemukan');

  if (jb.kategori !== 'one_time_akhir') {
    throw new Error('Jenis biaya ini bukan kategori milestone / one_time_akhir');
  }

  // Check if bill already exists
  const { data: tSnap, error: tError } = await supabase
    .from('tagihan')
    .select('id')
    .eq('mahasiswa_id', mahasiswaId)
    .eq('jenis_biaya_id', jenisBiayaId);

  if (tError) throw tError;
  if (tSnap && tSnap.length > 0) {
    throw new Error(`Tagihan ${jb.nama} sudah ada untuk mahasiswa ini`);
  }

  // Get matching tariff
  const nominal = await getTarif(jenisBiayaId, mhs.angkatan_id, mhs.jurusan_id);
  if (nominal <= 0 && jenisBiayaId !== 'BIMBINGAN_1' && jenisBiayaId !== 'BIMBINGAN_2') {
    throw new Error('Tarif untuk biaya ini belum diatur untuk angkatan/jurusan mahasiswa ini');
  }

  const { error: insertError } = await supabase
    .from('tagihan')
    .insert({
      mahasiswa_id: mahasiswaId,
      semester_id: null,
      jenis_pembayaran: jb.id as PaymentType,
      label: jb.nama,
      nominal,
      sks_jumlah: null,
      status: 'belum_bayar',
      total_dibayar: 0,
      cicilan_ke: 0,
      max_cicilan: 1,
      jenis_biaya_id: jenisBiayaId,
    });

  if (insertError) throw insertError;
  updateDashboardStats().catch(console.error);
}

export async function generateTagihanKonversi(
  mahasiswaId: string,
  sksJumlah: number
): Promise<void> {
  const { data: mhs, error: mhsError } = await supabase
    .from('mahasiswa')
    .select('*')
    .eq('id', mahasiswaId)
    .single();

  if (mhsError || !mhs) throw new Error('Mahasiswa tidak ditemukan');

  // Look up conversion tariff
  let tariffPerSks = await getTarif('KNV', mhs.angkatan_id, mhs.jurusan_id);
  if (tariffPerSks <= 0) {
    // Fallback: SPP flat divided by 20 (SKS standard)
    const sppFlat = await getTarif('SPP', mhs.angkatan_id, mhs.jurusan_id);
    tariffPerSks = sppFlat > 0 ? Math.round(sppFlat / 20) : 0;
  }

  if (tariffPerSks <= 0) {
    throw new Error('Tarif SPP / Konversi belum diatur untuk angkatan/jurusan ini');
  }

  const nominal = tariffPerSks * sksJumlah;

  const { error: insertError } = await supabase
    .from('tagihan')
    .insert({
      mahasiswa_id: mahasiswaId,
      semester_id: null,
      jenis_pembayaran: 'KNV' as PaymentType,
      label: `Konversi SKS (${sksJumlah} SKS)`,
      nominal,
      sks_jumlah: sksJumlah,
      status: 'belum_bayar',
      total_dibayar: 0,
      cicilan_ke: 0,
      max_cicilan: 1,
      jenis_biaya_id: 'KNV',
    });

  if (insertError) throw insertError;
  updateDashboardStats().catch(console.error);
}

export async function checkKmsHoldsForSemester(
  mahasiswaId: string,
  semesterId: string
): Promise<KmsHold | null> {
  const { data, error } = await supabase
    .from('kms_hold')
    .select('*')
    .eq('mahasiswa_id', mahasiswaId)
    .eq('semester_id', semesterId)
    .eq('status', 'open')
    .limit(1);

  if (error || !data || data.length === 0) return null;
  const d = data[0];
  return {
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    semesterId: d.semester_id,
    status: d.status,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    releasedAt: d.released_at ? { seconds: new Date(d.released_at).getTime() / 1000 } : null,
    releasedBy: d.released_by,
  } as unknown as KmsHold;
}

export async function releaseKmsHoldManual(
  holdId: string,
  adminId: string
): Promise<void> {
  // Get the KMS Hold info first to know who it belongs to
  const { data: holdData, error: getError } = await supabase
    .from('kms_hold')
    .select('*')
    .eq('id', holdId)
    .single();

  if (getError || !holdData) throw new Error('KMS Hold tidak ditemukan');

  // Update KMS Hold to released
  const { error: updateHoldError } = await supabase
    .from('kms_hold')
    .update({
      status: 'released',
      released_at: new Date().toISOString(),
      released_by: adminId,
    })
    .eq('id', holdId);

  if (updateHoldError) throw updateHoldError;

  // Approve acc_kemahasiswaan request if there is one waiting
  const { error: updateAccError } = await supabase
    .from('acc_kemahasiswaan')
    .update({
      status: 'disetujui',
      disetujui_pada: new Date().toISOString(),
      disetujui_oleh: adminId,
    })
    .eq('mahasiswa_id', holdData.mahasiswa_id)
    .eq('semester_id', holdData.semester_id)
    .eq('status', 'menunggu');

  if (updateAccError) throw updateAccError;

  try {
    // Notify admin
    await createNotification(
      'all',
      'KMS Hold Dilepas',
      `Hold registrasi mahasiswa telah dilepas secara manual.`,
      'waiting_list',
      '/acc-kemahasiswaan'
    );
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}
