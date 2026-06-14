/**
 * Format angka ke format Rupiah Indonesia.
 * @example formatRupiah(50000) → "Rp 50.000"
 * @example formatRupiah(1500000) → "Rp 1.500.000"
 */
export function formatRupiah(amount: number): string {
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);

  return `Rp ${formatted}`;
}

/**
 * Parse string format Rupiah kembali ke angka.
 * @example parseRupiah("Rp 50.000") → 50000
 * @example parseRupiah("1.500.000") → 1500000
 */
export function parseRupiah(formatted: string): number {
  // Remove "Rp", spaces, dots — keep only digits
  const numericString = formatted.replace(/[^\d]/g, '');
  return parseInt(numericString, 10) || 0;
}

/**
 * Format angka ke format singkat untuk display di dashboard.
 * @example formatRupiahShort(1500000) → "Rp 1,5 Jt"
 * @example formatRupiahShort(2500000000) → "Rp 2,5 M"
 */
export function formatRupiahShort(amount: number): string {
  if (amount >= 1_000_000_000) {
    const value = amount / 1_000_000_000;
    return `Rp ${value.toFixed(1).replace('.', ',')} M`;
  }
  if (amount >= 1_000_000) {
    const value = amount / 1_000_000;
    return `Rp ${value.toFixed(1).replace('.', ',')} Jt`;
  }
  if (amount >= 1_000) {
    const value = amount / 1_000;
    return `Rp ${value.toFixed(0)} Rb`;
  }
  return formatRupiah(amount);
}
