import { Timestamp } from 'firebase/firestore';

/**
 * Safely convert any "timestamp-like" value into a JavaScript Date.
 *
 * Handles:
 *  - Firestore `Timestamp` objects  (has `.toDate()`)
 *  - Plain `{ seconds, nanoseconds }` from JSON restore
 *  - ISO date strings
 *  - epoch milliseconds (number)
 *  - `Date` instances
 *
 * Returns `null` if the value can't be parsed, preventing crashes
 * on pages that call `.toDate()` on corrupted data.
 */
export function safeToDate(value: any): Date | null {
  if (!value) return null;

  // Already a Date
  if (value instanceof Date) return value;

  // Firestore Timestamp (has `.toDate()`)
  if (typeof value.toDate === 'function') {
    try {
      return value.toDate();
    } catch {
      return null;
    }
  }

  // Plain object from JSON restore: { seconds: number, nanoseconds: number }
  if (
    typeof value === 'object' &&
    typeof value.seconds === 'number'
  ) {
    try {
      return new Timestamp(value.seconds, value.nanoseconds || 0).toDate();
    } catch {
      return new Date(value.seconds * 1000);
    }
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
