import type { Tagihan, Semester } from '@/types';
import { PER_SEMESTER_TYPES } from '@/types';
import { safeToDate } from '@/lib/utils/date';

/**
 * Determine the chronological order index of a semester based on its startDate.
 * Lower index = earlier semester.
 * Returns -1 if the semester is not found.
 */
function getSemesterOrder(semesterId: string, semesterList: Semester[]): number {
  // Sort semesters by startDate ascending to get chronological order
  const sorted = [...semesterList].sort((a, b) => {
    const dateA = safeToDate(a.startDate);
    const dateB = safeToDate(b.startDate);
    if (!dateA || !dateB) return 0;
    return dateA.getTime() - dateB.getTime();
  });

  return sorted.findIndex((s) => s.id === semesterId);
}

/**
 * Check whether a tagihan should be visible based on the active semester.
 *
 * Rules:
 * - One-time tagihan (semesterId === null) → always visible
 * - Per-semester tagihan (SPP, REG, etc.) → visible only if the
 *   tagihan's semester is chronologically ≤ the active semester
 *
 * @param tagihan - The tagihan to check
 * @param activeSemesterId - The ID of the currently active semester (null if none)
 * @param semesterList - Full list of semesters for ordering comparison
 */
export function isTagihanVisible(
  tagihan: Tagihan,
  activeSemesterId: string | null,
  semesterList: Semester[]
): boolean {
  // If the tagihan is not released yet, it is not visible or payable
  if (tagihan.status === 'belum_rilis') return false;

  // One-time tagihan (no semester) → always visible
  if (!tagihan.semesterId) return true;

  // If no active semester is set, hide per-semester tagihan
  if (!activeSemesterId) return false;

  // Check if this is a per-semester type
  const isPerSemester = PER_SEMESTER_TYPES.includes(tagihan.jenisPembayaran);
  if (!isPerSemester) {
    // Non per-semester type with semesterId → still visible
    return true;
  }

  // Compare chronological order: tagihan semester ≤ active semester
  const tagihanOrder = getSemesterOrder(tagihan.semesterId, semesterList);
  const activeOrder = getSemesterOrder(activeSemesterId, semesterList);

  // If either semester is not found in the list, show the tagihan (safe fallback)
  if (tagihanOrder === -1 || activeOrder === -1) return true;

  return tagihanOrder <= activeOrder;
}

/**
 * Filter a list of tagihan to only include those that are currently visible
 * based on the active semester.
 */
export function filterVisibleTagihan(
  tagihanList: Tagihan[],
  activeSemesterId: string | null,
  semesterList: Semester[]
): Tagihan[] {
  return tagihanList.filter((t) => isTagihanVisible(t, activeSemesterId, semesterList));
}
