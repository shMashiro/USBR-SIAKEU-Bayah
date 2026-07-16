/**
 * Safely convert any "timestamp-like" value into a JavaScript Date.
 *
 * Handles:
 *  - Plain `{ seconds, nanoseconds }` from JSON restore or API
 *  - ISO date strings (Supabase)
 *  - epoch milliseconds (number)
 *  - `Date` instances
 *
 * Returns `null` if the value can't be parsed.
 */
export function safeToDate(value: any): Date | null {
  if (!value) return null;

  // Already a Date
  if (value instanceof Date) return value;

  // Firestore-like Timestamp helper (if it has .toDate())
  if (typeof value.toDate === 'function') {
    try {
      return value.toDate();
    } catch {
      return null;
    }
  }

  // Plain object: { seconds: number, nanoseconds: number }
  if (
    typeof value === 'object' &&
    typeof value.seconds === 'number'
  ) {
    return new Date(value.seconds * 1000);
  }

  // ISO string or parseable string
  if (typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  // Epoch milliseconds
  if (typeof value === 'number') {
    return new Date(value);
  }

  return null;
}

