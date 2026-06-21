import {
  collection,
  doc,
  getDocs,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { AccKemahasiswaan, AccKemahasiswaanStatus } from '@/types';

const COLLECTION = 'acc_kemahasiswaan';

export async function getAccKemahasiswaanList(filters?: {
  status?: AccKemahasiswaanStatus;
}): Promise<AccKemahasiswaan[]> {
  let q;

  if (filters?.status) {
    q = query(
      collection(db, COLLECTION),
      where('status', '==', filters.status)
    );
  } else {
    q = query(collection(db, COLLECTION));
  }

  const snapshot = await getDocs(q);
  const results = snapshot.docs.map(
    (d) => ({ id: d.id, ...d.data() } as AccKemahasiswaan)
  );

  // Sort createdAt desc in memory to avoid composite index
  results.sort((a, b) => {
    const timeA = a.createdAt?.seconds || 0;
    const timeB = b.createdAt?.seconds || 0;
    return timeB - timeA;
  });

  return results;
}

export async function approveAccKemahasiswaan(
  id: string,
  adminId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    status: 'disetujui',
    disetujuiPada: serverTimestamp(),
    disetujuiOleh: adminId,
  });
}
