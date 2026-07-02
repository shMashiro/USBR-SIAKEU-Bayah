import React from 'react';

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

type StatusVariant =
  | 'belum_bayar'
  | 'cicilan'
  | 'lunas'
  | 'aktif'
  | 'active'
  | 'dibatalkan'
  | 'waiting'
  | 'inactive'
  | 'cuti'
  | 'lulus'
  | 'keluar'
  | 'belum_rilis'
  | 'pindahan';

export interface StatusBadgeProps {
  status: StatusVariant;
  /** For 'cicilan' variant: current installment number */
  cicilanKe?: number;
  /** For 'cicilan' variant: total installment count */
  maxCicilan?: number;
  /** Additional CSS classes */
  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Style & label map                                                 */
/* ------------------------------------------------------------------ */

interface BadgeConfig {
  label: string;
  bg: string;
  text: string;
  strikethrough?: boolean;
}

const VARIANT_MAP: Record<StatusVariant, BadgeConfig> = {
  belum_bayar: {
    label: 'Belum Bayar',
    bg: 'bg-red-100',
    text: 'text-red-700',
  },
  cicilan: {
    label: 'Cicilan',
    bg: 'bg-amber-100',
    text: 'text-amber-700',
  },
  lunas: {
    label: 'Lunas',
    bg: 'bg-green-100',
    text: 'text-green-700',
  },
  aktif: {
    label: 'Aktif',
    bg: 'bg-green-100',
    text: 'text-green-700',
  },
  active: {
    label: 'Aktif',
    bg: 'bg-green-100',
    text: 'text-green-700',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    bg: 'bg-gray-100',
    text: 'text-gray-500',
    strikethrough: true,
  },
  waiting: {
    label: 'Menunggu',
    bg: 'bg-amber-100',
    text: 'text-amber-700',
  },
  inactive: {
    label: 'Nonaktif',
    bg: 'bg-red-100',
    text: 'text-red-700',
  },
  cuti: {
    label: 'Cuti',
    bg: 'bg-yellow-100',
    text: 'text-yellow-700',
  },
  lulus: {
    label: 'Lulus',
    bg: 'bg-blue-100',
    text: 'text-blue-700',
  },
  keluar: {
    label: 'Keluar',
    bg: 'bg-gray-100',
    text: 'text-gray-500',
  },
  pindahan: {
    label: 'Pindahan',
    bg: 'bg-purple-100',
    text: 'text-purple-700',
  },
  belum_rilis: {
    label: 'Belum Rilis',
    bg: 'bg-gray-100',
    text: 'text-gray-500',
  },
};

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export default function StatusBadge({
  status,
  cicilanKe,
  maxCicilan,
  className = '',
}: StatusBadgeProps) {
  const config = VARIANT_MAP[status];

  if (!config) {
    return (
      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium bg-gray-100 text-gray-600 ${className}`}>
        {status}
      </span>
    );
  }

  let displayLabel = config.label;

  // Show cicilan progress when data is provided
  if (status === 'cicilan' && cicilanKe !== undefined && maxCicilan !== undefined) {
    displayLabel = `Cicilan ${cicilanKe}/${maxCicilan}`;
  }

  return (
    <span
      className={`
        inline-flex items-center rounded-full px-3 py-1
        text-xs font-medium
        ${config.bg} ${config.text}
        ${config.strikethrough ? 'line-through' : ''}
        ${className}
      `}
    >
      {displayLabel}
    </span>
  );
}
