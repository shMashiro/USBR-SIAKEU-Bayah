import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch,
  WriteBatch,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type {
  Tagihan,
  Mahasiswa,
  Angkatan,
  JenisBiaya,
  TarifBiaya,
  KmsHold,
  TagihanPaymentItem,
  PaymentType,
  Semester,
} from '@/types';
import { createNotification } from './notifikasi';
import { getStudentSemesterNumber, parseSemesterId } from '@/lib/utils/semester';

// Collection constants
const TAGIHAN_COL = 'tagihan';
const MAHASISWA_COL = 'mahasiswa';
const ANGKATAN_COL = 'angkatan';
const SEMESTER_COL = 'semester';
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

/**
 * Generate ALL tagihan for a student at once when they are registered.
 * Creates tagihan for:
 *  - Pembayaran Awal (PMB, PKK, DSP) — always belum_bayar
 *  - Per-Semester 1–8 (SPP, REG, Praktikum for Penjas) — belum_bayar if semester is active/past, belum_rilis otherwise
 *  - Biaya Akhir (BKM, PPL, SKB, BIM, SDG, WSD) — always belum_rilis until triggered
 *
 * Nominal is taken from angkatan.biaya (BiayaAngkatan).
 * Skips any tagihan that already exists to avoid duplicates.
 */
export async function generateAllTagihanForStudent(mahasiswaId: string): Promise<void> {
  const mhsRef = doc(db, MAHASISWA_COL, mahasiswaId);
  const mhsSnap = await getDoc(mhsRef);
  if (!mhsSnap.exists()) throw new Error('Mahasiswa tidak ditemukan');
  const mhs = mhsSnap.data() as Mahasiswa;

  // Load angkatan biaya
  const angkatanRef = doc(db, ANGKATAN_COL, mhs.angkatanId);
  const angkatanSnap = await getDoc(angkatanRef);
  if (!angkatanSnap.exists()) throw new Error('Data angkatan tidak ditemukan');
  const angkatan = { id: angkatanSnap.id, ...angkatanSnap.data() } as Angkatan;
  const biaya = angkatan.biaya;

  // Load all semesters (sorted chronologically)
  const semesterSnap = await getDocs(
    query(collection(db, SEMESTER_COL), orderBy('startDate', 'asc'))
  );
  const allSemesters: Semester[] = semesterSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Semester)
  );

  // Find active semester
  const activeSemester = allSemesters.find((s) => s.isActive) || null;
  const activeSemesterNumber = activeSemester
    ? getStudentSemesterNumber(activeSemester.id, mhs.angkatanId)
    : null;

  // Build a map: semesterKe → Semester (for the angkatan)
  const semesterByNumber = new Map<number, Semester>();
  for (const sem of allSemesters) {
    const num = getStudentSemesterNumber(sem.id, mhs.angkatanId);
    if (num !== null && num >= 1 && num <= 8) {
      semesterByNumber.set(num, sem);
    }
  }

  // Get existing tagihans to avoid duplicates
  const existingSnap = await getDocs(
    query(collection(db, TAGIHAN_COL), where('mahasiswaId', '==', mahasiswaId))
  );
  const existingKeys = new Set<string>();
  existingSnap.docs.forEach((d) => {
    const t = d.data() as Tagihan;
    // Key: jenisPembayaran + semesterKe (or 'null')
    existingKeys.add(`${t.jenisPembayaran}_${t.semesterKe ?? 'null'}`);
  });

  const isPenjas = (mhs.prodi || '').toLowerCase().includes('penjas');
  const batch = writeBatch(db);
  let count = 0;

  const addTagihan = (
    jenis: string,
    label: string,
    nominal: number,
    status: 'belum_rilis' | 'belum_bayar',
    semesterKe: number | null,
    semesterId: string | null,
    maxCicilan: number
  ) => {
    const key = `${jenis}_${semesterKe ?? 'null'}`;
    if (existingKeys.has(key)) return; // skip duplicate
    const ref = doc(collection(db, TAGIHAN_COL));
    const tagihan = {
      mahasiswaId,
      semesterId,
      jenisPembayaran: jenis,
      label,
      nominal,
      sksJumlah: null,
      status,
      totalDibayar: 0,
      cicilanKe: 0,
      maxCicilan,
      jenisBiayaId: null,
      semesterKe,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
    batch.set(ref, tagihan);
    count++;
  };

  // 1. PEMBAYARAN AWAL
  if (biaya.pmb > 0) addTagihan('PMB', 'Biaya PMB', biaya.pmb, 'belum_bayar', null, null, 1);
  if (biaya.pkkmb > 0) addTagihan('PKK', 'Biaya PKKMB', biaya.pkkmb, 'belum_bayar', null, null, 1);
  if (biaya.dsp > 0) addTagihan('DSP', 'Dana Sumbangan Pendidikan (DSP)', biaya.dsp, 'belum_bayar', null, null, 1);

  // 2. PER SEMESTER 1–8
  for (let s = 1; s <= 8; s++) {
    const isReleased =
      activeSemesterNumber !== null && activeSemesterNumber !== undefined
        ? s <= activeSemesterNumber
        : false;
    const statusSem: 'belum_rilis' | 'belum_bayar' = isReleased ? 'belum_bayar' : 'belum_rilis';
    const sem = semesterByNumber.get(s) || null;
    const semId = sem?.id || null;

    // SPP
    const sppNominal = biaya.spp_per_jurusan?.[mhs.prodi] ?? 0;
    addTagihan('SPP', `SPP Semester ${s}`, sppNominal, statusSem, s, semId, 5);

    // REG
    addTagihan('REG', `Registrasi & Kemahasiswaan Semester ${s}`, biaya.reg_kms ?? 0, statusSem, s, semId, 1);

    // Praktikum (Penjas only)
    if (isPenjas) {
      addTagihan('PRK', `Biaya Praktikum Semester ${s}`, 0, statusSem, s, semId, 1);
    }
  }

  // 3. BIAYA AKHIR — always belum_rilis initially
  if (biaya.bkm > 0) addTagihan('BKM', 'BKM (Bakti Karya Mahasiswa / KKN)', biaya.bkm, 'belum_rilis', null, null, 1);
  if (biaya.pplk > 0) addTagihan('PPL', 'PPLK / Kerja Praktik', biaya.pplk, 'belum_rilis', null, null, 1);
  if (biaya.sk_bim > 0) addTagihan('SKB', 'SK Bimbingan', biaya.sk_bim, 'belum_rilis', null, null, 1);
  addTagihan('BIM', 'Bimbingan', biaya.bimbingan ?? 0, 'belum_rilis', null, null, 1);
  if (biaya.sidang > 0) addTagihan('SDG', 'Sidang', biaya.sidang, 'belum_rilis', null, null, 1);
  if (biaya.wisuda > 0) addTagihan('WSD', 'Wisuda', biaya.wisuda, 'belum_rilis', null, null, 1);
  addTagihan('SKL', 'Biaya SKL (Surat Keterangan Lulus)', 0, 'belum_rilis', null, null, 1);

  if (count > 0) {
    await batch.commit();
  }
}

/**
 * When a new semester is activated, transition all matching belum_rilis tagihans
 * to belum_bayar for all students, and link them to the activated semesterId.
 *
 * Called after setActiveSemester() in semester service.
 *
 * @param semesterId - The newly activated semester ID
 */
export async function activateTagihanForSemester(semesterId: string): Promise<void> {
  // Load all angkatan
  const angkatanSnap = await getDocs(collection(db, ANGKATAN_COL));
  const allAngkatan = angkatanSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  } as Angkatan));

  // For each angkatan, compute what semesterKe this activated semester is
  const angkatanSemesterMap = new Map<string, number>(); // angkatanId → semesterKe
  for (const ang of allAngkatan) {
    const num = getStudentSemesterNumber(semesterId, ang.id);
    if (num !== null && num >= 1 && num <= 8) {
      angkatanSemesterMap.set(ang.id, num);
    }
  }

  if (angkatanSemesterMap.size === 0) return;

  // Batch update tagihans that are belum_rilis for the matching semesterKe per angkatan
  const batchSize = 400;
  let currentBatch = writeBatch(db);
  let batchCount = 0;
  const batches: WriteBatch[] = [currentBatch];

  for (const [angkatanId, semesterKe] of angkatanSemesterMap.entries()) {
    // Get all mahasiswa in this angkatan
    const mhsSnap = await getDocs(
      query(collection(db, MAHASISWA_COL), where('angkatanId', '==', angkatanId))
    );
    const mahasiswaIds = mhsSnap.docs.map((d) => d.id);

    // Firestore `in` supports max 30 items — chunk the IDs
    const chunkSize = 30;
    for (let i = 0; i < mahasiswaIds.length; i += chunkSize) {
      const chunk = mahasiswaIds.slice(i, i + chunkSize);
      if (chunk.length === 0) continue;

      const tagihanSnap = await getDocs(
        query(
          collection(db, TAGIHAN_COL),
          where('mahasiswaId', 'in', chunk),
          where('semesterKe', '==', semesterKe),
          where('status', '==', 'belum_rilis')
        )
      );

      for (const tagihanDoc of tagihanSnap.docs) {
        if (batchCount >= batchSize) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          batchCount = 0;
        }
        currentBatch.update(tagihanDoc.ref, {
          status: 'belum_bayar',
          semesterId,
          updatedAt: serverTimestamp(),
        });
        batchCount++;
      }
    }
  }

  // Commit all batches
  for (const b of batches) {
    await b.commit();
  }
}
