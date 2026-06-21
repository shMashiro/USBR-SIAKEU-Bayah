'use client';

import { PDFDownloadLink } from '@react-pdf/renderer';
import { Printer } from 'lucide-react';
import { TunggakanDocument } from './TunggakanPDF';
import type { Mahasiswa, Tagihan } from '@/types';

interface PrintTunggakanButtonProps {
  mahasiswa: Mahasiswa;
  tagihanList: Tagihan[];
}

export default function PrintTunggakanButton({ mahasiswa, tagihanList }: PrintTunggakanButtonProps) {
  return (
    <PDFDownloadLink
      document={<TunggakanDocument mahasiswa={mahasiswa} tagihanList={tagihanList} />}
      fileName={`Tunggakan_${mahasiswa.nim}.pdf`}
      className="
        inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-3.5 py-2
        text-sm font-medium text-white shadow-sm hover:bg-[#162d4a]
        active:scale-[0.98] transition-all duration-200 cursor-pointer
      "
    >
      {({ loading }) => (
        <>
          <Printer size={15} className={loading ? 'animate-pulse' : ''} />
          {loading ? 'Menyiapkan PDF...' : 'Cetak Tunggakan'}
        </>
      )}
    </PDFDownloadLink>
  );
}
