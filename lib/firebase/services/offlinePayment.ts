import { createPembayaran } from './pembayaran';

export interface OfflinePayment {
  id: string;
  wizardData: {
    mahasiswaId: string;
    selectedTagihan: { tagihanId: string; nominal: number }[];
    tanggalInput: string; // Serialized Date
    catatan?: string | null;
  };
  admin: { uid: string; nama: string };
  mahasiswaData: { nama: string; nim: string };
  createdAt: string;
}

const STORAGE_KEY = 'offline_payments';

export function getOfflinePayments(): OfflinePayment[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.error('Failed to load offline payments', err);
    return [];
  }
}

export function saveOfflinePayment(payment: Omit<OfflinePayment, 'id' | 'createdAt'>): OfflinePayment {
  const newPayment: OfflinePayment = {
    ...payment,
    id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
  };

  const payments = getOfflinePayments();
  payments.push(newPayment);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payments));
  return newPayment;
}

export function removeOfflinePayment(id: string): void {
  const payments = getOfflinePayments().filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payments));
}

export interface SyncResult {
  success: boolean;
  paymentId?: string;
  tempId: string;
  error?: any;
}

export async function syncOfflinePayments(): Promise<SyncResult[]> {
  const payments = getOfflinePayments();
  if (payments.length === 0) return [];

  const results: SyncResult[] = [];
  
  for (const payment of payments) {
    try {
      // Reconstruct PaymentWizardData
      const wizardData = {
        mahasiswaId: payment.wizardData.mahasiswaId,
        mahasiswa: null,
        selectedTagihan: payment.wizardData.selectedTagihan,
        tanggalInput: new Date(payment.wizardData.tanggalInput),
        catatan: payment.wizardData.catatan || '',
      };

      const newId = await createPembayaran(
        wizardData,
        payment.admin,
        payment.mahasiswaData
      );

      // Remove from localStorage if successfully saved to Firestore
      removeOfflinePayment(payment.id);
      
      results.push({
        success: true,
        paymentId: newId,
        tempId: payment.id,
      });
    } catch (err: any) {
      console.error(`Failed to sync payment ${payment.id}:`, err);
      results.push({
        success: false,
        tempId: payment.id,
        error: err,
      });
    }
  }

  return results;
}

/**
 * Checks if a firestore error is a quota exhaustion error.
 */
export function isQuotaError(err: any): boolean {
  if (!err) return false;
  const message = (err.message || '').toLowerCase();
  const code = (err.code || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    message.includes('quota exceeded') ||
    message.includes('resource-exhausted') ||
    message.includes('quota') ||
    message.includes('exhausted')
  );
}
