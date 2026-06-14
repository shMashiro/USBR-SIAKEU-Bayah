'use client';

import { PDFDownloadLink } from '@react-pdf/renderer';
import { Printer } from 'lucide-react';
import { ReceiptDocument } from './ReceiptPDF';
import type { Pembayaran } from '@/types';

interface PrintReceiptButtonProps {
  pembayaran: Pembayaran;
}

export default function PrintReceiptButton({ pembayaran }: PrintReceiptButtonProps) {
  return (
    <PDFDownloadLink
      document={<ReceiptDocument pembayaran={pembayaran} />}
      fileName={`Nota_${pembayaran.notaId.replace(/\//g, '_')}.pdf`}
      className="
        inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-4 py-2.5
        text-sm font-medium text-white shadow-sm hover:bg-[#162d4a]
        active:scale-[0.98] transition-all duration-200 cursor-pointer
      "
    >
      {({ loading }) => (
        <>
          <Printer size={16} className={loading ? 'animate-pulse' : ''} />
          {loading ? 'Menyiapkan Nota...' : 'Cetak Nota PDF'}
        </>
      )}
    </PDFDownloadLink>
  );
}
