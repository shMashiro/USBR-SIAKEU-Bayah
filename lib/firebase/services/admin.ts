import {
  collection,
  doc,
  getDocs,
  updateDoc,
  query,
  orderBy,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { Admin } from '@/types';

const COLLECTION = 'admins';

export async function getAdminList(): Promise<Admin[]> {
  const q = query(collection(db, COLLECTION));
  const snapshot = await getDocs(q);
  const results = snapshot.docs.map((d) => ({ uid: d.id, ...d.data() } as Admin));
  results.sort((a, b) => {
    const timeA = a.createdAt?.seconds || 0;
    const timeB = b.createdAt?.seconds || 0;
    return timeB - timeA;
  });
  return results;
}

export async function getWaitingAdmins(): Promise<Admin[]> {
  const q = query(
    collection(db, COLLECTION),
    where('status', '==', 'waiting')
  );
  const snapshot = await getDocs(q);
  const results = snapshot.docs.map((d) => ({ uid: d.id, ...d.data() } as Admin));
  results.sort((a, b) => {
    const timeA = a.createdAt?.seconds || 0;
    const timeB = b.createdAt?.seconds || 0;
    return timeB - timeA;
  });
  return results;
}

export async function approveAdmin(uid: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, uid), {
    status: 'active',
    approvedAt: new Date(),
  });
}

export async function deactivateAdmin(uid: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, uid), {
    status: 'inactive',
  });
}

export async function reactivateAdmin(uid: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, uid), {
    status: 'active',
  });
}

export async function updateAdminProfile(
  uid: string,
  data: { nama?: string; photoURL?: string | null }
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, uid), data);
}
