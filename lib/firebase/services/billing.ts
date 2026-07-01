import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  serverTimestamp,
  writeBatch,
  WriteBatch,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type {
  Tagihan,
  Mahasiswa,
  JenisBiaya,
  TarifBiaya,
  KmsHold,
  TagihanPaymentItem,
  PaymentType,
} from '@/types';
import { createNotification } from './notifikasi';
import { updateDashboardStats } from './dashboard';

// Collection constants
const TAGIHAN_COL = 'tagihan';
const MAHASISWA_COL = 'mahasiswa';
const JENIS_BIAYA_COL = 'jenis_biaya';
const TARIF_BIAYA_COL = 'tarif_biaya';
const KMS_HOLDS_COL = 'kms_holds';
const PAYMENT_ITEMS_COL = 'tagihan_payment_items';
const ACC_COL = 'acc_kemahasiswaan';

/**
 * Recalculate status and totalPaid for a single Tagihan based on its Payment Items.
 * This is the SINGLE source of truth for writing status/totalDibayar.
 */
export async function recalculateTagihanStatus(
  tagihanId: string,
  batch?: WriteBatch
): Promise<{ status: string; totalDibayar: number }> {
  // Query all payment items for this tagihan
  const q = query(
    collection(db, PAYMENT_ITEMS_COL),
    where('tagihanId', '==', tagihanId)
  );
  const snapshot = await getDocs(q);
  
  let totalDibayar = 0;
  snapshot.docs.forEach((d) => {
    const item = d.data() as TagihanPaymentItem;
    totalDibayar += item.nominal;
  });

  // Get the tagihan document to know the required nominal
  const tagihanRef = doc(db, TAGIHAN_COL, tagihanId);
  const tagihanSnap = await getDoc(tagihanRef);
  if (!tagihanSnap.exists()) {
    throw new Error(`Tagihan ${tagihanId} tidak ditemukan`);
  }
  const tagihanData = tagihanSnap.data() as Tagihan;

  let status: 'belum_bayar' | 'cicilan' | 'lunas' = 'belum_bayar';
  if (totalDibayar >= tagihanData.nominal) {
    status = 'lunas';
  } else if (totalDibayar > 0) {
    status = 'cicilan';
  }

  const updateData = {
    totalDibayar,
    status,
    updatedAt: serverTimestamp(),
  };

  if (batch) {
    batch.update(tagihanRef, updateData);
  } else {
    await updateDoc(tagihanRef, updateData);
  }

  return { status, totalDibayar };
}

/**
 * Get matching TarifBiaya for an angkatan, jenisBiaya, and jurusan.
 * Specific jurusan-specific tarif takes priority over global default tarif.
 */
export async function getTarif(
  jenisBiayaId: string,
  angkatanId: string,
  jurusanId?: string | null
): Promise<number> {
  // TODO: BIMBINGAN_1 and BIMBINGAN_2 nominal not confirmed yet by Mashiro
  if (jenisBiayaId === 'BIMBINGAN_1' || jenisBiayaId === 'BIMBINGAN_2') {
    console.warn(`Tarif untuk ${jenisBiayaId} belum dikonfirmasi. Returning 0.`);
    return 0;
  }

  const q = query(
    collection(db, TARIF_BIAYA_COL),
    where('jenisBiayaId', '==', jenisBiayaId),
    where('angkatanId', '==', angkatanId)
  );
  const snapshot = await getDocs(q);
  const list = snapshot.docs.map((d) => d.data() as TarifBiaya);

  if (list.length === 0) {
    return 0;
  }

  // 1. Look for specific jurusan match
  if (jurusanId) {
    const specificTarif = list.find((t) => t.jurusanId === jurusanId);
    if (specificTarif) return specificTarif.nominal;
  }

  // 2. Look for default match (jurusanId is null)
  const defaultTarif = list.find((t) => t.jurusanId === null);
  if (defaultTarif) return defaultTarif.nominal;

  return 0;
}

/**
 * Generate one_time_awal bills (PMB, PKKMB, DSP) for a new student.
 */
export async function generateTagihanAwal(mahasiswaId: string): Promise<void> {
  const mhsRef = doc(db, MAHASISWA_COL, mahasiswaId);
  const mhsSnap = await getDoc(mhsRef);
  if (!mhsSnap.exists()) throw new Error('Mahasiswa tidak ditemukan');
  const mhs = mhsSnap.data() as Mahasiswa;

  // Find all jenis_biaya with kategori = 'one_time_awal'
  const jbQuery = query(
    collection(db, JENIS_BIAYA_COL),
    where('kategori', '==', 'one_time_awal')
  );
  const jbSnap = await getDocs(jbQuery);
  const jenisBiayaList = jbSnap.docs.map((d) => ({ id: d.id, ...d.data() } as JenisBiaya));

  const batch = writeBatch(db);
  let createdCount = 0;

  for (const jb of jenisBiayaList) {
    // Check if bill already exists
    const tQuery = query(
      collection(db, TAGIHAN_COL),
      where('mahasiswaId', '==', mahasiswaId),
      where('jenisBiayaId', '==', jb.id)
    );
    const tSnap = await getDocs(tQuery);
    if (!tSnap.empty) continue;

    // Get matching tariff
    const nominal = await getTarif(jb.id, mhs.angkatanId, mhs.jurusanId);
    if (nominal <= 0) continue;

    const tRef = doc(collection(db, TAGIHAN_COL));
    const tagihan: Omit<Tagihan, 'id'> = {
      mahasiswaId,
      semesterId: null,
      jenisPembayaran: jb.id as PaymentType, // Mapping ID to legacy PaymentType
      label: jb.nama,
      nominal,
      sksJumlah: null,
      status: 'belum_bayar',
      totalDibayar: 0,
      cicilanKe: 0,
      maxCicilan: 1,
      jenisBiayaId: jb.id,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    batch.set(tRef, tagihan);
    createdCount++;
  }

  if (createdCount > 0) {
    await batch.commit();
    // Update dashboard stats (non-blocking)
    updateDashboardStats().catch(console.error);
  }
}

/**
 * Generate per_semester bills (REG, SPP) for a student and place a KMS hold.
 */
export async function generateTagihanForSemester(
  mahasiswaId: string,
  semesterId: string
): Promise<void> {
  const mhsRef = doc(db, MAHASISWA_COL, mahasiswaId);
  const mhsSnap = await getDoc(mhsRef);
  if (!mhsSnap.exists()) throw new Error('Mahasiswa tidak ditemukan');
  const mhs = mhsSnap.data() as Mahasiswa;

  const semRef = doc(db, 'semester', semesterId);
  const semSnap = await getDoc(semRef);
  if (!semSnap.exists()) throw new Error('Semester tidak ditemukan');
  const sem = semSnap.data() as any;

  // Find all jenis_biaya with kategori = 'per_semester'
  const jbQuery = query(
    collection(db, JENIS_BIAYA_COL),
    where('kategori', '==', 'per_semester')
  );
  const jbSnap = await getDocs(jbQuery);
  const jenisBiayaList = jbSnap.docs.map((d) => ({ id: d.id, ...d.data() } as JenisBiaya));

  const batch = writeBatch(db);
  let createdCount = 0;

  for (const jb of jenisBiayaList) {
    // Check if bill already exists for this semester
    const tQuery = query(
      collection(db, TAGIHAN_COL),
      where('mahasiswaId', '==', mahasiswaId),
      where('semesterId', '==', semesterId),
      where('jenisBiayaId', '==', jb.id)
    );
    const tSnap = await getDocs(tQuery);
    if (!tSnap.empty) continue;

    // Get matching tariff
    const nominal = await getTarif(jb.id, mhs.angkatanId, mhs.jurusanId);
    if (nominal <= 0) continue;

    const tRef = doc(collection(db, TAGIHAN_COL));
    const tagihan: Omit<Tagihan, 'id'> = {
      mahasiswaId,
      semesterId,
      jenisPembayaran: jb.id as PaymentType,
      label: `${jb.nama} - ${sem.label}`,
      nominal,
      sksJumlah: null,
      status: 'belum_bayar',
      totalDibayar: 0,
      cicilanKe: 0,
      maxCicilan: jb.id === 'SPP' ? 5 : 1,
      jenisBiayaId: jb.id,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    batch.set(tRef, tagihan);
    createdCount++;
  }

  // Create KMS Hold document for the semester (dipasang sekali saat semester aktif)
  const holdQuery = query(
    collection(db, KMS_HOLDS_COL),
    where('mahasiswaId', '==', mahasiswaId),
    where('semesterId', '==', semesterId)
  );
  const holdSnap = await getDocs(holdQuery);

  if (holdSnap.empty) {
    const holdRef = doc(collection(db, KMS_HOLDS_COL));
    const kmsHold: Omit<KmsHold, 'id'> = {
      mahasiswaId,
      semesterId,
      status: 'open',
      createdAt: Timestamp.now(),
      releasedAt: null,
      releasedBy: null,
    };
    batch.set(holdRef, kmsHold);
    createdCount++;
  }

  if (createdCount > 0) {
    await batch.commit();
    // Update dashboard stats (non-blocking)
    updateDashboardStats().catch(console.error);
  }
}

/**
 * Generate manual milestone bill (one_time_akhir) for a student (BKM, PPL, etc).
 */
export async function generateTagihanMilestone(
  mahasiswaId: string,
  jenisBiayaId: string
): Promise<void> {
  const mhsRef = doc(db, MAHASISWA_COL, mahasiswaId);
  const mhsSnap = await getDoc(mhsRef);
  if (!mhsSnap.exists()) throw new Error('Mahasiswa tidak ditemukan');
  const mhs = mhsSnap.data() as Mahasiswa;

  const jbRef = doc(db, JENIS_BIAYA_COL, jenisBiayaId);
  const jbSnap = await getDoc(jbRef);
  if (!jbSnap.exists()) throw new Error('Jenis biaya tidak ditemukan');
  const jb = jbSnap.data() as JenisBiaya;

  if (jb.kategori !== 'one_time_akhir') {
    throw new Error('Jenis biaya ini bukan kategori milestone / one_time_akhir');
  }

  // Check if bill already exists
  const tQuery = query(
    collection(db, TAGIHAN_COL),
    where('mahasiswaId', '==', mahasiswaId),
    where('jenisBiayaId', '==', jenisBiayaId)
  );
  const tSnap = await getDocs(tQuery);
  if (!tSnap.empty) {
    throw new Error(`Tagihan ${jb.nama} sudah ada untuk mahasiswa ini`);
  }

  // Get matching tariff
  const nominal = await getTarif(jenisBiayaId, mhs.angkatanId, mhs.jurusanId);
  // (Note: BIMBINGAN_1 and BIMBINGAN_2 return 0, we can create them with 0 and add TODO notice)
  if (nominal <= 0 && jenisBiayaId !== 'BIMBINGAN_1' && jenisBiayaId !== 'BIMBINGAN_2') {
    throw new Error('Tarif untuk biaya ini belum diatur untuk angkatan/jurusan mahasiswa ini');
  }

  const tRef = doc(collection(db, TAGIHAN_COL));
  const tagihan: Omit<Tagihan, 'id'> = {
    mahasiswaId,
    semesterId: null,
    jenisPembayaran: jb.id as PaymentType,
    label: jb.nama,
    nominal,
    sksJumlah: null,
    status: 'belum_bayar',
    totalDibayar: 0,
    cicilanKe: 0,
    maxCicilan: 1,
    jenisBiayaId,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  await setDoc(tRef, tagihan);
  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);
}

/**
 * Generate manual konversi SKS bill (per_unit) for a transfer student.
 */
export async function generateTagihanKonversi(
  mahasiswaId: string,
  sksJumlah: number
): Promise<void> {
  const mhsRef = doc(db, MAHASISWA_COL, mahasiswaId);
  const mhsSnap = await getDoc(mhsRef);
  if (!mhsSnap.exists()) throw new Error('Mahasiswa tidak ditemukan');
  const mhs = mhsSnap.data() as Mahasiswa;

  const jbRef = doc(db, JENIS_BIAYA_COL, 'KNV');
  const jbSnap = await getDoc(jbRef);
  if (!jbSnap.exists()) throw new Error('Jenis biaya KNV (Konversi) tidak ditemukan');
  const jb = jbSnap.data() as JenisBiaya;

  // Look up conversion tariff (e.g. rate per SKS)
  let tariffPerSks = await getTarif('KNV', mhs.angkatanId, mhs.jurusanId);
  if (tariffPerSks <= 0) {
    // Fallback: SPP flat divided by 20 (SKS standard)
    const sppFlat = await getTarif('SPP', mhs.angkatanId, mhs.jurusanId);
    tariffPerSks = sppFlat > 0 ? Math.round(sppFlat / 20) : 0;
  }

  if (tariffPerSks <= 0) {
    throw new Error('Tarif SPP / Konversi belum diatur untuk angkatan/jurusan ini');
  }

  const nominal = tariffPerSks * sksJumlah;

  const tRef = doc(collection(db, TAGIHAN_COL));
  const tagihan: Omit<Tagihan, 'id'> = {
    mahasiswaId,
    semesterId: null,
    jenisPembayaran: 'KNV' as PaymentType,
    label: `Konversi SKS (${sksJumlah} SKS)`,
    nominal,
    sksJumlah,
    status: 'belum_bayar',
    totalDibayar: 0,
    cicilanKe: 0,
    maxCicilan: 1,
    jenisBiayaId: 'KNV',
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  await setDoc(tRef, tagihan);
  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);
}

/**
 * Check if a student has an open KMS hold for a specific semester.
 */
export async function checkKmsHoldsForSemester(
  mahasiswaId: string,
  semesterId: string
): Promise<KmsHold | null> {
  const q = query(
    collection(db, KMS_HOLDS_COL),
    where('mahasiswaId', '==', mahasiswaId),
    where('semesterId', '==', semesterId),
    where('status', '==', 'open')
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as KmsHold;
}

/**
 * Manually release a KMS hold by an Admin.
 * Also approves any pending ACC Kemahasiswaan for that student and semester.
 */
export async function releaseKmsHoldManual(
  holdId: string,
  adminId: string
): Promise<void> {
  const holdRef = doc(db, KMS_HOLDS_COL, holdId);
  const holdSnap = await getDoc(holdRef);
  if (!holdSnap.exists()) throw new Error('KMS Hold tidak ditemukan');
  const holdData = holdSnap.data() as KmsHold;

  const batch = writeBatch(db);

  // Update KMS Hold to released
  batch.update(holdRef, {
    status: 'released',
    releasedAt: serverTimestamp(),
    releasedBy: adminId,
  });

  // Approve acc_kemahasiswaan request if there is one waiting
  const accQuery = query(
    collection(db, ACC_COL),
    where('mahasiswaId', '==', holdData.mahasiswaId),
    where('semesterId', '==', holdData.semesterId),
    where('status', '==', 'menunggu')
  );
  const accSnap = await getDocs(accQuery);

  accSnap.docs.forEach((d) => {
    batch.update(d.ref, {
      status: 'disetujui',
      disetujuiPada: serverTimestamp(),
      disetujuiOleh: adminId,
    });
  });

  await batch.commit();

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
