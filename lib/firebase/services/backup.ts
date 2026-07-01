import {
  collection,
  getDocs,
  writeBatch,
  doc,
  addDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { format } from 'date-fns';

export interface BackupHistoryItem {
  id: string;
  createdAt: any;
  fileName: string;
  ukuranFile: string;
  type: 'manual' | 'otomatis';
  status: 'berhasil' | 'gagal';
}

export async function createManualBackup(adminName: string, selectedCollections?: string[]): Promise<{ fileName: string; fileContent: string }> {
  const allCollections = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'notifikasi',
    'jenis_biaya',
    'tarif_biaya',
    'kms_holds',
    'tagihan_payment_items',
  ];

  const targetCollections = selectedCollections && selectedCollections.length > 0
    ? allCollections.filter(c => selectedCollections.includes(c))
    : allCollections;

  const backupData: Record<string, any[]> = {};

  try {
    for (const colName of targetCollections) {
      const snap = await getDocs(collection(db, colName));
      backupData[colName] = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
    }

    // Convert to JSON and create Blob
    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });

    // Format: backup_YYYY-MM-DD_HHMMSS.json
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
    const fileName = `backup_${dateStr}_${timeStr}.json`;

    // 2. Log in backup_logs (NO Storage upload!)
    await addDoc(collection(db, 'backup_logs'), {
      createdAt: serverTimestamp(),
      fileName,
      fileUrl: '',
      ukuranFile: `${(blob.size / 1024).toFixed(2)} KB`,
      type: 'manual',
      status: 'berhasil',
      createdByNama: adminName,
      backupCollections: targetCollections,
    });

    return { fileName, fileContent: jsonStr };
  } catch (error) {
    console.error('Manual backup failed:', error);
    try {
      await addDoc(collection(db, 'backup_logs'), {
        createdAt: serverTimestamp(),
        fileName: `backup_failed_${format(new Date(), 'yyyyMMdd_HHmmss')}.json`,
        fileUrl: '',
        ukuranFile: '0 KB',
        type: 'manual',
        status: 'gagal',
        createdByNama: adminName,
      });
    } catch (logErr) {
      console.error('Failed to log backup failure:', logErr);
    }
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

export interface DuplicateItem {
  collection: string;
  id: string;
  existingData: any;
  backupData: any;
}

export async function detectDuplicates(backupData: any): Promise<DuplicateItem[]> {
  const collections = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'notifikasi',
    'jenis_biaya',
    'tarif_biaya',
    'kms_holds',
    'tagihan_payment_items',
  ];

  const duplicates: DuplicateItem[] = [];

  for (const colName of collections) {
    if (!backupData[colName] || !Array.isArray(backupData[colName])) {
      continue;
    }

    const snap = await getDocs(collection(db, colName));
    const existingMap = new Map(snap.docs.map(d => [d.id, d.data()]));

    for (const item of backupData[colName]) {
      const { id, ...data } = item;
      if (existingMap.has(id)) {
        duplicates.push({
          collection: colName,
          id,
          existingData: existingMap.get(id),
          backupData: data,
        });
      }
    }
  }

  return duplicates;
}

export async function restoreFromBackup(
  backupData: any,
  currentAdminUid?: string,
  resolutions: Record<string, 'replace' | 'skip'> = {}
): Promise<void> {
  const collections = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'notifikasi',
    'jenis_biaya',
    'tarif_biaya',
    'kms_holds',
    'tagihan_payment_items',
  ];

  // 1. Validate format & default missing ones to empty arrays
  for (const colName of collections) {
    if (!backupData[colName]) {
      backupData[colName] = [];
    }
    if (!Array.isArray(backupData[colName])) {
      throw new Error(
        `Format file backup tidak valid: data "${colName}" tidak berbentuk array.`
      );
    }
  }

  // 2. Additive Restore
  for (const colName of collections) {
    // Special rule for admins: if backup contains empty admins list, preserve current admins completely
    if (colName === 'admins' && backupData.admins.length === 0) {
      continue;
    }

    let batch = writeBatch(db);
    let count = 0;

    for (const item of backupData[colName]) {
      const { id, ...data } = item;
      const processedData = deepConvertTimestamps({ ...data });
      const docRef = doc(db, colName, id);

      const resKey = `${colName}/${id}`;
      const resolution = resolutions[resKey];

      // Handle duplicate resolution
      if (resolution === 'skip') {
        continue;
      }

      // Never overwrite the currently logged-in admin unless explicitly chosen
      if (colName === 'admins' && currentAdminUid && id === currentAdminUid) {
        if (resolution !== 'replace') {
          continue;
        }
      }

      batch.set(docRef, processedData);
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
