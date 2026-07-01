import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
  limit,
  getCountFromServer,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { Mahasiswa, MahasiswaFormData } from '@/types';
import { generateTagihanAwal, generateTagihanKonversi } from './billing';
import { updateDashboardStats } from './dashboard';

const COLLECTION = 'mahasiswa';

export async function getMahasiswaList(filters?: {
  angkatanId?: string;
  status?: string;
  search?: string;
}): Promise<Mahasiswa[]> {
  let q = query(collection(db, COLLECTION));
  const constraints = [];

  if (filters?.angkatanId) {
    constraints.push(where('angkatanId', '==', filters.angkatanId));
  }
  if (filters?.status) {
    constraints.push(where('statusMahasiswa', '==', filters.status));
  }

  if (constraints.length > 0) {
    q = query(collection(db, COLLECTION), ...constraints);
  }

  const snapshot = await getDocs(q);
  let results = snapshot.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Mahasiswa)
  );

  // Sort by nama ascending in memory to avoid Firestore index requirements
  results.sort((a, b) => {
    const nameA = a.nama || '';
    const nameB = b.nama || '';
    return nameA.localeCompare(nameB, 'id');
  });

  // Client-side search filter (Firestore doesn't support LIKE)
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
  const snap = await getDoc(doc(db, COLLECTION, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Mahasiswa;
}

export async function getMahasiswaByNIM(nim: string): Promise<Mahasiswa | null> {
  const q = query(
    collection(db, COLLECTION),
    where('nim', '==', nim),
    limit(1)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const d = snapshot.docs[0];
  return { id: d.id, ...d.data() } as Mahasiswa;
}

export async function createMahasiswa(data: MahasiswaFormData): Promise<string> {
  // Check NIM uniqueness
  const existing = await getMahasiswaByNIM(data.nim);
  if (existing) throw new Error(`NIM ${data.nim} sudah terdaftar`);

  const docRef = await addDoc(collection(db, COLLECTION), {
    nim: data.nim,
    nama: data.nama,
    prodi: data.prodi,
    angkatanId: data.angkatanId,
    statusMahasiswa: data.statusMahasiswa,
    isPindahan: data.isPindahan,
    konversiTotal: data.konversiTotal || null,
    konversiDibayar: data.isPindahan ? 0 : null,
    jurusanId: data.jurusanId || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  
  const mhsId = docRef.id;

  try {
    await generateTagihanAwal(mhsId);
    if (data.isPindahan && data.konversiTotal && data.konversiTotal > 0) {
      await generateTagihanKonversi(mhsId, data.konversiTotal);
    }
  } catch (err) {
    console.error('Failed to auto-generate tagihan:', err);
  }

  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);

  return mhsId;
}

export async function updateMahasiswa(
  id: string,
  data: Partial<MahasiswaFormData>
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMahasiswa(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id));
  // Update dashboard stats (non-blocking)
  updateDashboardStats().catch(console.error);
}

export async function countMahasiswaAktif(): Promise<number> {
  const q = query(
    collection(db, COLLECTION),
    where('statusMahasiswa', '==', 'aktif')
  );
  const countSnap = await getCountFromServer(q);
  return countSnap.data().count;
}
