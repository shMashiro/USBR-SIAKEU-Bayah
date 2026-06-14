import {
  collection,
  getDocs,
  writeBatch,
  doc,
  addDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase/client';

export interface BackupHistoryItem {
  id: string;
  createdAt: any;
  fileName: string;
  ukuranFile: string;
  type: 'manual' | 'otomatis';
  status: 'berhasil' | 'gagal';
}

export async function createManualBackup(adminName: string): Promise<string> {
  const collections = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'notifikasi',
  ];
  const backupData: Record<string, any[]> = {};

  // Fetch all collections concurrently
  const snapshots = await Promise.all(
    collections.map((colName) => getDocs(collection(db, colName)))
  );

  collections.forEach((colName, idx) => {
    backupData[colName] = snapshots[idx].docs.map((d) => ({ id: d.id, ...d.data() }));
  });

  const jsonString = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });

  // Format: backup_YYYY-MM-DD_HHMMSS.json
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const fileName = `backup_${dateStr}_${timeStr}.json`;

  try {
    // 1. Upload to Firebase Storage
    const storageRef = ref(storage, `backups/${fileName}`);
    await uploadBytes(storageRef, blob);
    const fileUrl = await getDownloadURL(storageRef);

    // 2. Log in backup_logs
    const logRef = await addDoc(collection(db, 'backup_logs'), {
      createdAt: serverTimestamp(),
      fileName,
      fileUrl,
      ukuranFile: `${(blob.size / 1024).toFixed(2)} KB`,
      type: 'manual',
      status: 'berhasil',
      createdByNama: adminName,
    });

    return logRef.id;
  } catch (error) {
    console.error('Backup upload failed:', error);
    // Log failed backup
    await addDoc(collection(db, 'backup_logs'), {
      createdAt: serverTimestamp(),
      fileName,
      fileUrl: '',
      ukuranFile: `${(blob.size / 1024).toFixed(2)} KB`,
      type: 'manual',
      status: 'gagal',
      createdByNama: adminName,
    });
    throw error;
  }
}

export async function getBackupHistory(): Promise<BackupHistoryItem[]> {
  const q = collection(db, 'backup_logs');
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        createdAt: data.createdAt,
        fileName: data.fileName,
        ukuranFile: data.ukuranFile,
        type: data.type,
        status: data.status,
      } as BackupHistoryItem;
    })
    .sort((a, b) => {
      const aTime = a.createdAt?.toDate?.()?.getTime() || 0;
      const bTime = b.createdAt?.toDate?.()?.getTime() || 0;
      return bTime - aTime;
    });
}

/**
 * Recursively walk an object/array and convert any plain
 * `{ seconds, nanoseconds }` shapes back to Firestore Timestamps.
 * This is critical for restore: the JSON serialization flattens
 * Timestamps into plain objects, and nested fields (e.g. pembayaran.items[])
 * were previously missed.
 */
function deepConvertTimestamps(obj: any): any {
  if (obj === null || obj === undefined) return obj;

  // Check if this value itself is a serialized Timestamp
  if (
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    typeof obj.seconds === 'number' &&
    typeof obj.nanoseconds === 'number' &&
    Object.keys(obj).length === 2
  ) {
    return new Timestamp(obj.seconds, obj.nanoseconds);
  }

  // Recurse into arrays
  if (Array.isArray(obj)) {
    return obj.map((item) => deepConvertTimestamps(item));
  }

  // Recurse into plain objects
  if (typeof obj === 'object') {
    const result: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      result[key] = deepConvertTimestamps(obj[key]);
    }
    return result;
  }

  // Primitives pass through
  return obj;
}

export async function restoreFromBackup(backupData: any, currentAdminUid?: string): Promise<void> {
  const collections = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'notifikasi',
  ];

  // 1. Validate format
  for (const colName of collections) {
    if (!backupData[colName] || !Array.isArray(backupData[colName])) {
      throw new Error(
        `Format file backup tidak valid: data "${colName}" tidak ditemukan.`
      );
    }
  }

  // 2. Recreate collections (clear and write)
  for (const colName of collections) {
    // Special rule for admins: if backup contains empty admins list, preserve current admins completely
    if (colName === 'admins' && backupData.admins.length === 0) {
      continue;
    }

    const snap = await getDocs(collection(db, colName));

    // Delete existing
    let batch = writeBatch(db);
    let count = 0;
    for (const d of snap.docs) {
      // Never delete the currently logged-in admin to prevent lockout
      if (colName === 'admins' && currentAdminUid && d.id === currentAdminUid) {
        continue;
      }
      batch.delete(doc(db, colName, d.id));
      count++;
      if (count >= 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }

    // Write backup data
    batch = writeBatch(db);
    count = 0;
    for (const item of backupData[colName]) {
      const { id, ...data } = item;
      const processedData = deepConvertTimestamps({ ...data });


      batch.set(doc(db, colName, id), processedData);
      count++;
      if (count >= 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  }
}
