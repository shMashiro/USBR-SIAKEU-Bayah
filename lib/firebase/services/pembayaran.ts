import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
  writeBatch,
  setDoc,
  Timestamp,
  limit,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type {
  Pembayaran,
  PembayaranItem,
  Tagihan,
  PaymentWizardData,
} from '@/types';
import { generateNotaId } from '@/lib/utils/notaId';
import { getActiveSemester } from './semester';
import { createNotification } from './notifikasi';
import { recalculateTagihanStatus, checkKmsHoldsForSemester } from './billing';
import { updateDashboardStats } from './dashboard';

const PEMBAYARAN_COL = 'pembayaran';
const TAGIHAN_COL = 'tagihan';
const COUNTER_COL = 'nota_counter';

// ============================================================
// Tagihan
// ============================================================

export async function getTagihanByMahasiswa(
  mahasiswaId: string,
  semesterId?: string
): Promise<Tagihan[]> {
  let q = query(
    collection(db, TAGIHAN_COL),
    where('mahasiswaId', '==', mahasiswaId)
  );

  if (semesterId) {
    q = query(
      collection(db, TAGIHAN_COL),
      where('mahasiswaId', '==', mahasiswaId),
      where('semesterId', '==', semesterId)
    );
  }

  const snapshot = await getDocs(q);
  const tagihans = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Tagihan));
  return tagihans.sort((a, b) => {
    const tA = a.createdAt ? (a.createdAt as any).toDate?.()?.getTime() || 0 : 0;
    const tB = b.createdAt ? (b.createdAt as any).toDate?.()?.getTime() || 0 : 0;
    return tB - tA;
  });
}

export async function getUnpaidTagihan(mahasiswaId: string): Promise<Tagihan[]> {
  const q = query(
    collection(db, TAGIHAN_COL),
    where('mahasiswaId', '==', mahasiswaId),
    where('status', 'in', ['belum_bayar', 'cicilan'])
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Tagihan));
}

export async function getAllUnpaidTagihan(): Promise<Tagihan[]> {
  const q = query(
    collection(db, TAGIHAN_COL),
    where('status', 'in', ['belum_bayar', 'cicilan'])
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Tagihan));
}

export async function createTagihan(data: Omit<Tagihan, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const docRef = await addDoc(collection(db, TAGIHAN_COL), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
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
  let q;

  if (filters?.mahasiswaId) {
    q = query(
      collection(db, PEMBAYARAN_COL),
      where('mahasiswaId', '==', filters.mahasiswaId)
    );
    if (filters.limitCount) {
      q = query(q, limit(filters.limitCount));
    }
  } else {
    q = query(
      collection(db, PEMBAYARAN_COL),
      orderBy('createdAt', 'desc'),
      limit(filters?.limitCount || 50)
    );
  }

  const snapshot = await getDocs(q);
  let results = snapshot.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Pembayaran)
  );

  results.sort((a, b) => {
    const tA = a.createdAt ? (a.createdAt as any).toDate?.()?.getTime() || 0 : 0;
    const tB = b.createdAt ? (b.createdAt as any).toDate?.()?.getTime() || 0 : 0;
    return tB - tA;
  });

  if (filters?.status) {
    results = results.filter((p) => p.status === filters.status);
  }

  return results;
}

export async function getPembayaranById(id: string): Promise<Pembayaran | null> {
  const snap = await getDoc(doc(db, PEMBAYARAN_COL, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Pembayaran;
}

async function getNextNotaCounter(): Promise<number> {
  const counterRef = doc(db, COUNTER_COL, 'global');
  const snap = await getDoc(counterRef);

  if (!snap.exists()) {
    await setDoc(counterRef, { count: 1 });
    return 1;
  }

  const current = snap.data().count as number;
  const next = current + 1;
  await updateDoc(counterRef, { count: next });
  return next;
}

export async function createPembayaran(
  wizardData: PaymentWizardData,
  admin: { uid: string; nama: string },
  mahasiswaData: { nama: string; nim: string }
): Promise<string> {
  const counter = await getNextNotaCounter();
  const paymentTypes = wizardData.selectedTagihan.map((t) => t.tagihanId);

  // Get tagihan details for items
  const items: PembayaranItem[] = [];
  let totalNominal = 0;

  for (const sel of wizardData.selectedTagihan) {
    const tagihan = await getDoc(doc(db, TAGIHAN_COL, sel.tagihanId));
    if (tagihan.exists()) {
      const tData = tagihan.data() as Tagihan;
      items.push({
        tagihanId: sel.tagihanId,
        jenisPembayaran: tData.jenisPembayaran,
        label: tData.label,
        nominal: sel.nominal,
      });
      totalNominal += sel.nominal;
    }
  }

  const jenisList = items.map((i) => i.jenisPembayaran);
  const notaId = generateNotaId(jenisList, wizardData.tanggalInput, counter);

  const batch = writeBatch(db);

  // Create pembayaran document
  const pembayaranRef = doc(collection(db, PEMBAYARAN_COL));
  batch.set(pembayaranRef, {
    notaId,
    mahasiswaId: wizardData.mahasiswaId,
    mahasiswaNama: mahasiswaData.nama,
    mahasiswaNIM: mahasiswaData.nim,
    semesterId: null,
    adminId: admin.uid,
    adminNama: admin.nama,
    tanggalInput: Timestamp.fromDate(wizardData.tanggalInput),
    items,
    totalNominal,
    catatan: wizardData.catatan || null,
    status: 'aktif',
    alasanPembatalan: null,
    dibatalkanPada: null,
    dibatalkanOleh: null,
    createdAt: serverTimestamp(),
  });

  // Get active semester once for ACC Kemahasiswaan check
  const activeSemester = await getActiveSemester();

  // Track if we need to send ACC notification
  let accCreatedForSemesterLabel: string | null = null;

  // Create tagihan payment items
  for (const sel of wizardData.selectedTagihan) {
    const itemRef = doc(collection(db, 'tagihan_payment_items'));
    batch.set(itemRef, {
      tagihanId: sel.tagihanId,
      pembayaranId: pembayaranRef.id,
      nominal: sel.nominal,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();

  // Recalculate status and trigger KMS hold / ACC hooks
  for (const sel of wizardData.selectedTagihan) {
    const tagRef = doc(db, TAGIHAN_COL, sel.tagihanId);
    const tagSnap = await getDoc(tagRef);
    if (tagSnap.exists()) {
      const tData = tagSnap.data() as Tagihan;
      const { status: newStatus } = await recalculateTagihanStatus(sel.tagihanId);

      // ACC Kemahasiswaan: auto-create when REG becomes lunas AND there is an active hold
      if (
        tData.jenisPembayaran === 'REG' &&
        newStatus === 'lunas' &&
        tData.semesterId
      ) {
        // Check if there is an active hold for this student and semester
        const kmsHold = await checkKmsHoldsForSemester(wizardData.mahasiswaId, tData.semesterId);
        if (kmsHold && kmsHold.status === 'open') {
          // Check for existing entry to avoid duplicates
          const existingQuery = query(
            collection(db, 'acc_kemahasiswaan'),
            where('mahasiswaId', '==', wizardData.mahasiswaId),
            where('semesterId', '==', tData.semesterId)
          );
          const existingSnap = await getDocs(existingQuery);

          if (existingSnap.empty) {
            await addDoc(collection(db, 'acc_kemahasiswaan'), {
              mahasiswaId: wizardData.mahasiswaId,
              mahasiswaNama: mahasiswaData.nama,
              mahasiswaNIM: mahasiswaData.nim,
              semesterId: tData.semesterId,
              semesterLabel: activeSemester?.label || 'Semester Aktif',
              tagihanId: sel.tagihanId,
              pembayaranId: pembayaranRef.id,
              status: 'menunggu',
              createdAt: serverTimestamp(),
              disetujuiPada: null,
              disetujuiOleh: null,
            });
            accCreatedForSemesterLabel = activeSemester?.label || 'Semester Aktif';
          }
        }
      }
    }
  }

  // Send notification for ACC Kemahasiswaan (non-blocking)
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

  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);

  return pembayaranRef.id;
}

export async function cancelPembayaran(
  pembayaranId: string,
  alasan: string,
  adminId: string
): Promise<void> {
  const batch = writeBatch(db);
  const pembayaranRef = doc(db, PEMBAYARAN_COL, pembayaranId);
  const snap = await getDoc(pembayaranRef);

  if (!snap.exists()) throw new Error('Pembayaran tidak ditemukan');

  const pembayaran = snap.data() as Pembayaran;

  // Mark pembayaran as cancelled
  batch.update(pembayaranRef, {
    status: 'dibatalkan',
    alasanPembatalan: alasan,
    dibatalkanPada: serverTimestamp(),
    dibatalkanOleh: adminId,
  });

  // Revert each tagihan's payment items
  const itemsQuery = query(
    collection(db, 'tagihan_payment_items'),
    where('pembayaranId', '==', pembayaranId)
  );
  const itemsSnap = await getDocs(itemsQuery);
  itemsSnap.docs.forEach((d) => {
    batch.delete(d.ref);
  });

  await batch.commit();

  // Recalculate status for all affected tagihans
  for (const item of pembayaran.items) {
    await recalculateTagihanStatus(item.tagihanId);
  }

  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);
}
