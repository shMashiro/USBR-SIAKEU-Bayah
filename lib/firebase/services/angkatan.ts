import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { Angkatan, AngkatanFormData } from '@/types';

const COLLECTION = 'angkatan';

export async function getAngkatanList(): Promise<Angkatan[]> {
  const q = query(collection(db, COLLECTION), orderBy('tahunMasuk', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Angkatan));
}

export async function getAngkatanById(id: string): Promise<Angkatan | null> {
  const snap = await getDoc(doc(db, COLLECTION, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Angkatan;
}

export async function createAngkatan(data: AngkatanFormData): Promise<string> {
  const docRef = doc(db, COLLECTION, data.id);
  await setDoc(docRef, {
    namaAngkatan: data.namaAngkatan,
    tahunMasuk: data.tahunMasuk,
    biaya: data.biaya,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return data.id;
}

export async function updateAngkatan(
  id: string,
  data: Partial<AngkatanFormData>
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);
  await updateDoc(docRef, {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAngkatan(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id));
}
