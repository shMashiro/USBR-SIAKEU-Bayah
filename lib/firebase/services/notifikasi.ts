import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import type { NotifikasiTipe } from '@/types';

export async function createNotification(
  adminId: string,
  judul: string,
  pesan: string,
  tipe: NotifikasiTipe,
  href?: string
): Promise<string> {
  const docRef = await addDoc(collection(db, 'notifikasi'), {
    adminId,
    judul,
    pesan,
    tipe,
    isRead: false,
    href: href || null,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}
