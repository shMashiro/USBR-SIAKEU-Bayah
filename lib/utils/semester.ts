import type { SemesterTipe } from '@/types';

/**
 * Generate semester ID dari tahun ajar dan tipe.
 * @example generateSemesterId("2025/2026", "ganjil") → "2025_2026-ganjil"
 */
export function generateSemesterId(
  tahunAjar: string,
  tipe: SemesterTipe
): string {
  const normalized = tahunAjar.replace('/', '_');
  return `${normalized}-${tipe}`;
}

/**
 * Format semester label yang human-readable.
 * @example formatSemesterLabel("2025/2026", "ganjil") → "2025/2026 Ganjil"
 */
export function formatSemesterLabel(
  tahunAjar: string,
  tipe: string
): string {
  const tipeTitleCase = tipe.charAt(0).toUpperCase() + tipe.slice(1);
  return `${tahunAjar} ${tipeTitleCase}`;
}

/**
 * Parse semester ID kembali ke components.
 * @example parseSemesterId("2025_2026-ganjil") → { tahunAjar: "2025/2026", tipe: "ganjil" }
 */
export function parseSemesterId(semesterId: string): {
  tahunAjar: string;
  tipe: SemesterTipe;
} | null {
  const match = semesterId.match(/^(\d{4})_(\d{4})-(ganjil|genap)$/);
  if (!match) return null;

  return {
    tahunAjar: `${match[1]}/${match[2]}`,
    tipe: match[3] as SemesterTipe,
  };
}

/**
 * Generate daftar tahun ajar dari range.
 * @example generateTahunAjarList(2023, 2026) → ["2023/2024", "2024/2025", "2025/2026"]
 */
export function generateTahunAjarList(
  startYear: number,
  endYear: number
): string[] {
  const list: string[] = [];
  for (let year = startYear; year <= endYear; year++) {
    list.push(`${year}/${year + 1}`);
  }
  return list;
}

/**
 * Calculates a student's semester number (1 to 8) based on entry year (angkatanId) and current semester ID.
 */
export function getStudentSemesterNumber(
  semesterId: string,
  angkatanId: string
): number | null {
  const parsedSem = parseSemesterId(semesterId);
  if (!parsedSem) return null;

  const entryYear = parseInt(angkatanId, 10);
  if (isNaN(entryYear)) return null;

  const startYear = parseInt(parsedSem.tahunAjar.split('/')[0], 10);
  if (isNaN(startYear)) return null;

  const diff = startYear - entryYear;
  const multiplier = diff * 2;
  const offset = parsedSem.tipe === 'ganjil' ? 1 : 2;
  return multiplier + offset;
}
