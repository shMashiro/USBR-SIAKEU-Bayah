import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { Semester, SemesterFormData } from '@/types';
import { generateSemesterId, formatSemesterLabel } from '@/lib/utils/semester';
import { Timestamp } from 'firebase/firestore';
import { activateTagihanForSemester } from './billing';

const COLLECTION = 'semester';

export async function getSemesterList(): Promise<Semester[]> {
  const q = query(collection(db, COLLECTION), orderBy('startDate', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Semester));
}

export async function getSemesterById(id: string): Promise<Semester | null> {
  const snap = await getDoc(doc(db, COLLECTION, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Semester;
}

export async function getActiveSemester(): Promise<Semester | null> {
  const q = query(
    collection(db, COLLECTION),
    where('isActive', '==', true)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const d = snapshot.docs[0];
  return { id: d.id, ...d.data() } as Semester;
}

export async function createSemester(data: SemesterFormData): Promise<string> {
  const id = generateSemesterId(data.tahunAjar, data.tipe);
  const label = formatSemesterLabel(data.tahunAjar, data.tipe);

  await setDoc(doc(db, COLLECTION, id), {
    label,
    tahunAjar: data.tahunAjar,
    tipe: data.tipe,
    startDate: Timestamp.fromDate(data.startDate),
    endDate: Timestamp.fromDate(data.endDate),
    isActive: false,
    createdAt: serverTimestamp(),
  });
  return id;
}

export async function updateSemester(
  id: string,
  data: Partial<SemesterFormData>
): Promise<void> {
  const updateData: Record<string, unknown> = {};
  if (data.startDate) updateData.startDate = Timestamp.fromDate(data.startDate);
  if (data.endDate) updateData.endDate = Timestamp.fromDate(data.endDate);
  if (data.tahunAjar) updateData.tahunAjar = data.tahunAjar;
  if (data.tipe) updateData.tipe = data.tipe;
  if (data.tahunAjar && data.tipe) {
    updateData.label = formatSemesterLabel(data.tahunAjar, data.tipe);
  }
  await updateDoc(doc(db, COLLECTION, id), updateData);
}

export async function setActiveSemester(id: string): Promise<void> {
  // Deactivate all semesters, then activate the target
  const batch = writeBatch(db);
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where('isActive', '==', true))
  );
  snapshot.docs.forEach((d) => {
    batch.update(d.ref, { isActive: false });
  });
  batch.update(doc(db, COLLECTION, id), { isActive: true });
  await batch.commit();

  // Transition all belum_rilis tagihans for this semester to belum_bayar
  try {
    await activateTagihanForSemester(id);
  } catch (err) {
    console.error('Failed to activate tagihan for semester:', err);
  }
}

export async function deleteSemester(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id));
}
