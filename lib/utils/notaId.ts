import { PaymentType } from '@/types';

/**
 * Generate Nota ID sesuai format: xxx_dd/mm/yy_000000
 * 
 * @param jenisPembayaran - PaymentType tunggal atau array (jika multi)
 * @param tanggalInput - Tanggal transaksi
 * @param counter - Global counter dari nota_counter collection
 * @returns Formatted nota ID
 * 
 * @example generateNotaId(PaymentType.SPP, new Date('2025-06-12'), 1) → "SPP_12/06/25_000001"
 * @example generateNotaId([PaymentType.SPP, PaymentType.REG], new Date('2025-06-12'), 2) → "MUL_12/06/25_000002"
 */
export function generateNotaId(
  jenisPembayaran: PaymentType | PaymentType[],
  tanggalInput: Date,
  counter: number
): string {
  // Determine prefix: MUL if multiple items, otherwise the single payment type
  const prefix = Array.isArray(jenisPembayaran)
    ? jenisPembayaran.length > 1
      ? PaymentType.MUL
      : jenisPembayaran[0]
    : jenisPembayaran;

  // Format date as dd/mm/yy
  const dd = String(tanggalInput.getDate()).padStart(2, '0');
  const mm = String(tanggalInput.getMonth() + 1).padStart(2, '0');
  const yy = String(tanggalInput.getFullYear()).slice(-2);
  const dateStr = `${dd}/${mm}/${yy}`;

  // Pad counter to 6 digits
  const counterStr = String(counter).padStart(6, '0');

  return `${prefix}_${dateStr}_${counterStr}`;
}

/**
 * Parse nota ID ke components.
 * @param notaId - e.g. "SPP_12/06/25_000001"
 */
export function parseNotaId(notaId: string): {
  prefix: string;
  date: string;
  counter: number;
} | null {
  const parts = notaId.split('_');
  if (parts.length !== 3) return null;

  return {
    prefix: parts[0],
    date: parts[1],
    counter: parseInt(parts[2], 10),
  };
}
