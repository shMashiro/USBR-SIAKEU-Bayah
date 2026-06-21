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
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { Mahasiswa, MahasiswaFormData } from '@/types';
import { getAngkatanById } from './angkatan';
import { getActiveSemester } from './semester';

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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  
  const mhsId = docRef.id;

  try {
    const angkatan = await getAngkatanById(data.angkatanId);
    if (angkatan) {
      const activeSem = await getActiveSemester();
      const batch = writeBatch(db);
      const tagihanList: any[] = [];

      // 1. One-time fees
      if (angkatan.biaya.pmb > 0) {
        tagihanList.push({
          mahasiswaId: mhsId,
          semesterId: null,
          jenisPembayaran: 'PMB',
          label: 'PMB - Penerimaan Mahasiswa Baru',
          nominal: angkatan.biaya.pmb,
          sksJumlah: null,
          status: 'belum_bayar',
          totalDibayar: 0,
          cicilanKe: 0,
          maxCicilan: 1,
        });
      }
      
      if (angkatan.biaya.pkkmb > 0) {
        tagihanList.push({
          mahasiswaId: mhsId,
          semesterId: null,
          jenisPembayaran: 'PKK',
          label: 'PKKMB - Pengenalan Kehidupan Kampus',
          nominal: angkatan.biaya.pkkmb,
          sksJumlah: null,
          status: 'belum_bayar',
          totalDibayar: 0,
          cicilanKe: 0,
          maxCicilan: 1,
        });
      }

      if (angkatan.biaya.dsp > 0) {
        tagihanList.push({
          mahasiswaId: mhsId,
          semesterId: null,
          jenisPembayaran: 'DSP',
          label: 'DSP - Dana Sumbangan Pendidikan',
          nominal: angkatan.biaya.dsp,
          sksJumlah: null,
          status: 'belum_bayar',
          totalDibayar: 0,
          cicilanKe: 0,
          maxCicilan: 1,
        });
      }

      // KNV fee for transfer student
      if (data.isPindahan && data.konversiTotal && data.konversiTotal > 0) {
        const sppPerSks = angkatan.biaya.spp_per_jurusan?.[data.prodi] ?? 0;
        const nominalKnv = sppPerSks > 0 ? Math.round(sppPerSks / 20) * data.konversiTotal : 0;
        if (nominalKnv > 0) {
          tagihanList.push({
            mahasiswaId: mhsId,
            semesterId: null,
            jenisPembayaran: 'KNV',
            label: `Konversi SKS - ${data.konversiTotal} SKS`,
            nominal: nominalKnv,
            sksJumlah: data.konversiTotal,
            status: 'belum_bayar',
            totalDibayar: 0,
            cicilanKe: 0,
            maxCicilan: 1,
          });
        }
      }

      // 2. Active Semester fees
      if (activeSem) {
        if (angkatan.biaya.reg_kms > 0) {
          tagihanList.push({
            mahasiswaId: mhsId,
            semesterId: activeSem.id,
            jenisPembayaran: 'REG',
            label: `Registrasi & Kemahasiswaan - ${activeSem.label}`,
            nominal: angkatan.biaya.reg_kms,
            sksJumlah: null,
            status: 'belum_bayar',
            totalDibayar: 0,
            cicilanKe: 0,
            maxCicilan: 1,
          });
        }

        const nominalSpp = angkatan.biaya.spp_per_jurusan?.[data.prodi] ?? 0;
        if (nominalSpp > 0) {
          tagihanList.push({
            mahasiswaId: mhsId,
            semesterId: activeSem.id,
            jenisPembayaran: 'SPP',
            label: `SPP - ${activeSem.label}`,
            nominal: nominalSpp,
            sksJumlah: null,
            status: 'belum_bayar',
            totalDibayar: 0,
            cicilanKe: 0,
            maxCicilan: 5,
          });
        }
      }

      // Write tagihan in batch
      for (const tagihan of tagihanList) {
        const tRef = doc(collection(db, 'tagihan'));
        batch.set(tRef, {
          ...tagihan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      
      await batch.commit();
    }
  } catch (err) {
    console.error('Failed to auto-generate tagihan:', err);
  }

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
}

export async function countMahasiswaAktif(): Promise<number> {
  const q = query(
    collection(db, COLLECTION),
    where('statusMahasiswa', '==', 'aktif')
  );
  const snapshot = await getDocs(q);
  return snapshot.size;
}
