import {
  QueryDocumentSnapshot,
  SnapshotOptions,
  DocumentData,
  FirestoreDataConverter,
} from 'firebase/firestore';
import type {
  Admin,
  Angkatan,
  Semester,
  Mahasiswa,
  Tagihan,
  Pembayaran,
  Notifikasi,
  BackupLog,
  JenisBiaya,
  TarifBiaya,
  KmsHold,
  TagihanPaymentItem,
} from '@/types';

/**
 * Generic Firestore data converter factory.
 * Ensures type safety when reading/writing to Firestore.
 */
function createConverter<T extends DocumentData>(): FirestoreDataConverter<T> {
  return {
    toFirestore(data: T): DocumentData {
      return data as DocumentData;
    },
    fromFirestore(
      snapshot: QueryDocumentSnapshot,
      options: SnapshotOptions
    ): T {
      const data = snapshot.data(options);
      return { id: snapshot.id, ...data } as unknown as T;
    },
  };
}

// Specific converters for each collection
export const adminConverter = createConverter<Admin>();
export const angkatanConverter = createConverter<Angkatan>();
export const semesterConverter = createConverter<Semester>();
export const mahasiswaConverter = createConverter<Mahasiswa>();
export const tagihanConverter = createConverter<Tagihan>();
export const pembayaranConverter = createConverter<Pembayaran>();
export const notifikasiConverter = createConverter<Notifikasi>();
export const backupLogConverter = createConverter<BackupLog>();
export const jenisBiayaConverter = createConverter<JenisBiaya>();
export const tarifBiayaConverter = createConverter<TarifBiaya>();
export const kmsHoldConverter = createConverter<KmsHold>();
export const tagihanPaymentItemConverter = createConverter<TagihanPaymentItem>();

