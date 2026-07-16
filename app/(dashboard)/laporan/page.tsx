'use client';

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/lib/hooks/useAuth';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonCard, SkeletonTable } from '@/components/ui/LoadingSkeleton';
import { formatRupiah } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import { getPembayaranList } from '@/lib/supabase/services/pembayaran';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { toast } from 'sonner';
import type { Pembayaran } from '@/types';
import ExcelJS from 'exceljs';
import { pdf } from '@react-pdf/renderer';
import { LaporanDocument } from './LaporanPDF';
import {
  DollarSign,
  CreditCard,
  BarChart3,
  Calendar,
  FileSpreadsheet,
  FileText,
  Download,
  Receipt,
} from 'lucide-react';

const BULAN_LIST = [
  { value: 0, label: 'Januari' },
  { value: 1, label: 'Februari' },
  { value: 2, label: 'Maret' },
  { value: 3, label: 'April' },
  { value: 4, label: 'Mei' },
  { value: 5, label: 'Juni' },
  { value: 6, label: 'Juli' },
  { value: 7, label: 'Agustus' },
  { value: 8, label: 'September' },
  { value: 9, label: 'Oktober' },
  { value: 10, label: 'November' },
  { value: 11, label: 'Desember' },
];

export default function LaporanPage() {
  const { user, loading: authLoading } = useAuth();
  const [pembayaranList, setPembayaranList] = useState<Pembayaran[]>([]);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const currentYear = now.getFullYear();

  const [selectedBulan, setSelectedBulan] = useState(now.getMonth());
  const [selectedTahun, setSelectedTahun] = useState(currentYear);
  const [activeBulan, setActiveBulan] = useState(now.getMonth());
  const [activeTahun, setActiveTahun] = useState(currentYear);

  const tahunOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear - 2; y <= currentYear + 2; y++) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const data = await getPembayaranList();
        setPembayaranList(data);
      } catch (error) {
        console.error('Error fetching pembayaran data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Filter by active month/year
  const filteredData = useMemo(() => {
    return pembayaranList.filter((item) => {
      const tanggal = safeToDate(item.tanggalInput);
      if (!tanggal) return false;
      return (
        tanggal.getMonth() === activeBulan &&
        tanggal.getFullYear() === activeTahun
      );
    });
  }, [pembayaranList, activeBulan, activeTahun]);

  // Summary calculations
  const totalPemasukan = useMemo(() => {
    return filteredData
      .filter((item) => item.status === 'aktif')
      .reduce((sum, item) => sum + (item.totalNominal || 0), 0);
  }, [filteredData]);

  const totalPembayaran = useMemo(() => {
    return filteredData.filter((item) => item.status === 'aktif').length;
  }, [filteredData]);

  const jumlahTransaksi = useMemo(() => {
    return filteredData.length;
  }, [filteredData]);

  const handleTampilkan = () => {
    setActiveBulan(selectedBulan);
    setActiveTahun(selectedTahun);
  };

  const handleExportExcel = async () => {
    if (filteredData.length === 0) {
      toast.error('Tidak ada data untuk diexport');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Laporan Keuangan');

      // Add title
      worksheet.mergeCells('A1:G1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'Laporan Keuangan USBR Kampus Bayah';
      titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: '1E3A5F' } };
      titleCell.alignment = { horizontal: 'center' };

      worksheet.mergeCells('A2:G2');
      const periodCell = worksheet.getCell('A2');
      const monthLabel = BULAN_LIST.find((b) => b.value === activeBulan)?.label || '';
      periodCell.value = `Periode: ${monthLabel} ${activeTahun}`;
      periodCell.font = { name: 'Arial', size: 11, italic: true };
      periodCell.alignment = { horizontal: 'center' };

      worksheet.addRow([]); // Empty row

      // Table headers
      const headers = ['No', 'Nota ID', 'Tanggal', 'Nama Mahasiswa', 'NIM', 'Total Nominal', 'Status'];
      const headerRow = worksheet.addRow(headers);
      headerRow.eachCell((cell) => {
        cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '1E3A5F' },
        };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
      headerRow.height = 25;

      // Add data rows
      filteredData.forEach((item, index) => {
        const dateObj = safeToDate(item.tanggalInput);
        const dateStr = dateObj ? format(dateObj, 'dd/MM/yyyy') : '-';
        const row = worksheet.addRow([
          index + 1,
          item.notaId,
          dateStr,
          item.mahasiswaNama,
          item.mahasiswaNIM,
          item.totalNominal,
          item.status === 'aktif' ? 'Aktif' : 'Dibatalkan',
        ]);

        row.getCell(1).alignment = { horizontal: 'center' };
        row.getCell(2).font = { name: 'Courier New' };
        row.getCell(3).alignment = { horizontal: 'center' };
        row.getCell(5).font = { name: 'Courier New' };
        row.getCell(6).numFmt = '"Rp "#,##0'; // Currency formatting
        row.getCell(7).alignment = { horizontal: 'center' };

        // Apply border to all cells in data row
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'E2E8F0' } },
            left: { style: 'thin', color: { argb: 'E2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'E2E8F0' } },
            right: { style: 'thin', color: { argb: 'E2E8F0' } },
          };
        });
      });

      // Add total row
      worksheet.addRow([]);
      const totalRow = worksheet.addRow(['', '', '', '', 'Total Pemasukan:', totalPemasukan, '']);
      totalRow.getCell(5).font = { name: 'Arial', size: 11, bold: true };
      totalRow.getCell(6).font = { name: 'Arial', size: 11, bold: true, color: { argb: '16A34A' } };
      totalRow.getCell(6).numFmt = '"Rp "#,##0';

      // Auto fit column widths
      worksheet.columns.forEach((column) => {
        let maxLength = 0;
        column.eachCell?.({ includeEmpty: true }, (cell) => {
          const value = cell.value ? cell.value.toString() : '';
          if (value.length > maxLength) {
            maxLength = value.length;
          }
        });
        column.width = Math.max(maxLength + 3, 10);
      });

      // Write to buffer & trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Laporan_Keuangan_${monthLabel}_${activeTahun}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Laporan Excel berhasil di-export');
    } catch (error) {
      console.error('Error exporting Excel:', error);
      toast.error('Gagal meng-export laporan Excel');
    }
  };

  const handleExportPDF = async () => {
    if (filteredData.length === 0) {
      toast.error('Tidak ada data untuk diexport');
      return;
    }

    try {
      const monthLabel = BULAN_LIST.find((b) => b.value === activeBulan)?.label || '';
      const docElement = (
        <LaporanDocument
          data={filteredData}
          bulan={monthLabel}
          tahun={activeTahun}
          total={totalPemasukan}
        />
      );
      
      const asPdf = pdf(docElement);
      const blob = await asPdf.toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Laporan_Keuangan_${monthLabel}_${activeTahun}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Laporan PDF berhasil di-export');
    } catch (error) {
      console.error('Error exporting PDF:', error);
      toast.error('Gagal meng-export laporan PDF');
    }
  };

  const formatTanggal = (tanggalInput: any): string => {
    try {
      const date = safeToDate(tanggalInput);
      if (!date) return '-';
      return format(date, 'dd MMM yyyy', { locale: idLocale });
    } catch {
      return '-';
    }
  };

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div>
          <div className="h-8 w-52 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-4 w-80 bg-gray-100 rounded-lg animate-pulse mt-2" />
        </div>

        {/* Summary cards skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>

        {/* Table skeleton */}
        <SkeletonTable />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Laporan Keuangan</h1>
        <p className="text-sm text-[#6b7280] mt-1">
          Ringkasan dan laporan transaksi keuangan
        </p>
      </div>

      {/* Date Filter & Export */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {/* Date Filter */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-[#6b7280]">
              <Calendar className="w-4 h-4" />
              <span>Periode:</span>
            </div>

            <select
              value={selectedBulan}
              onChange={(e) => setSelectedBulan(Number(e.target.value))}
              className="w-full sm:w-auto px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] bg-white transition-colors"
            >
              {BULAN_LIST.map((bulan) => (
                <option key={bulan.value} value={bulan.value}>
                  {bulan.label}
                </option>
              ))}
            </select>

            <select
              value={selectedTahun}
              onChange={(e) => setSelectedTahun(Number(e.target.value))}
              className="w-full sm:w-auto px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] bg-white transition-colors"
            >
              {tahunOptions.map((tahun) => (
                <option key={tahun} value={tahun}>
                  {tahun}
                </option>
              ))}
            </select>

            <button
              onClick={handleTampilkan}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1e3a5f] hover:bg-[#162d4a] rounded-lg transition-colors"
            >
              Tampilkan
            </button>
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#16a34a] hover:bg-[#15803d] rounded-lg transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel
            </button>
            <button
              onClick={handleExportPDF}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#dc2626] hover:bg-[#b91c1c] rounded-lg transition-colors"
            >
              <FileText className="w-4 h-4" />
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Pemasukan */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Total Pemasukan
              </p>
              <p className="text-2xl font-bold text-[#16a34a] mt-1">
                {formatRupiah(totalPemasukan)}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center">
              <DollarSign className="w-6 h-6 text-[#16a34a]" />
            </div>
          </div>
        </div>

        {/* Total Pembayaran */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Total Pembayaran
              </p>
              <p className="text-2xl font-bold text-[#2563eb] mt-1">
                {totalPembayaran}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-[#2563eb]" />
            </div>
          </div>
        </div>

        {/* Jumlah Transaksi */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Jumlah Transaksi
              </p>
              <p className="text-2xl font-bold text-purple-600 mt-1">
                {jumlahTransaksi}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-purple-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Chart Placeholder */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">
            Grafik Pemasukan
          </h2>
        </div>
        <div className="p-8">
          <div className="border-2 border-dashed border-gray-200 rounded-xl h-64 flex flex-col items-center justify-center">
            <BarChart3 className="w-12 h-12 text-gray-300 mb-3" />
            <p className="text-sm text-[#6b7280]">
              Grafik akan ditampilkan di sini
            </p>
          </div>
        </div>
      </div>

      {/* Transaction Table */}
      {filteredData.length === 0 ? (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-12">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
              <Receipt className="w-8 h-8 text-gray-300" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              Tidak ada data pembayaran untuk periode ini
            </h3>
            <p className="text-sm text-[#6b7280]">
              Coba pilih periode bulan dan tahun yang berbeda
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">
                Daftar Transaksi
              </h2>
              <span className="text-sm text-[#6b7280]">
                {filteredData.length} transaksi
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50/80">
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    No
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Nota ID
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Tanggal
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Mahasiswa
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    NIM
                  </th>
                  <th className="text-right text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Total
                  </th>
                  <th className="text-center text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredData.map((item, index) => (
                  <tr
                    key={item.id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-5 py-3.5 text-sm text-gray-500">
                      {index + 1}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono font-medium text-[#1e3a5f]">
                      {item.notaId || item.id?.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-5 py-3.5 text-sm text-gray-600">
                      {formatTanggal(item.tanggalInput)}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                      {item.mahasiswaNama || '-'}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-gray-600">
                      {item.mahasiswaNIM || '-'}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-gray-900 text-right">
                      {formatRupiah(item.totalNominal || 0)}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
