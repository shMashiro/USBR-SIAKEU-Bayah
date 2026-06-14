import React from 'react';

/* ------------------------------------------------------------------ */
/*  SkeletonText — a single line placeholder                         */
/* ------------------------------------------------------------------ */

export interface SkeletonTextProps {
  /** Width of the skeleton line (CSS value, e.g. '60%' or '120px') */
  width?: string;
  /** Height in pixels, default 16 */
  height?: number;
  /** Additional CSS classes */
  className?: string;
}

export function SkeletonText({
  width = '100%',
  height = 16,
  className = '',
}: SkeletonTextProps) {
  return (
    <div
      className={`skeleton-shimmer rounded ${className}`}
      style={{ width, height }}
      aria-hidden="true"
      role="presentation"
    />
  );
}

/* ------------------------------------------------------------------ */
/*  SkeletonCard — card-shaped placeholder                            */
/* ------------------------------------------------------------------ */

export interface SkeletonCardProps {
  /** Number of text rows inside the card, default 3 */
  rows?: number;
  /** Additional CSS classes */
  className?: string;
}

export function SkeletonCard({ rows = 3, className = '' }: SkeletonCardProps) {
  return (
    <div
      className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100 space-y-3 ${className}`}
      aria-hidden="true"
      role="presentation"
    >
      {/* Header area */}
      <div className="flex items-center gap-3">
        <div className="skeleton-shimmer h-10 w-10 rounded-lg shrink-0" />
        <SkeletonText width="40%" height={14} />
      </div>

      {/* Body rows */}
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonText
          key={i}
          width={i === rows - 1 ? '50%' : '100%'}
          height={12}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  SkeletonTable — table-shaped placeholder                          */
/* ------------------------------------------------------------------ */

export interface SkeletonTableProps {
  /** Number of body rows, default 5 */
  rows?: number;
  /** Number of columns, default 4 */
  columns?: number;
  /** Additional CSS classes */
  className?: string;
}

export function SkeletonTable({
  rows = 5,
  columns = 4,
  className = '',
}: SkeletonTableProps) {
  return (
    <div
      className={`rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden ${className}`}
      aria-hidden="true"
      role="presentation"
    >
      {/* Table header */}
      <div className="flex gap-4 border-b border-gray-100 bg-gray-50/50 px-5 py-3">
        {Array.from({ length: columns }).map((_, i) => (
          <SkeletonText key={i} width={i === 0 ? '30%' : '20%'} height={12} />
        ))}
      </div>

      {/* Table rows */}
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="flex gap-4 border-b border-gray-50 last:border-0 px-5 py-3.5"
        >
          {Array.from({ length: columns }).map((_, colIdx) => (
            <SkeletonText
              key={colIdx}
              width={colIdx === 0 ? '30%' : '20%'}
              height={12}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Default export — convenience wrapper                              */
/* ------------------------------------------------------------------ */

const LoadingSkeleton = {
  Text: SkeletonText,
  Card: SkeletonCard,
  Table: SkeletonTable,
};

export default LoadingSkeleton;
