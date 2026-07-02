'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/hooks/useAuth';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonCard, SkeletonTable } from '@/components/ui/LoadingSkeleton';
import { formatRupiah } from '@/lib/utils/currency';
import { getMahasiswaList } from '@/lib/firebase/services/mahasiswa';
import { getAllUnpaidTagihan } from '@/lib/firebase/services/pembayaran';
import { getAngkatanList } from '@/lib/firebase/services/angkatan';
import { getActiveSemester, getSemesterList } from '@/lib/firebase/services/semester';
import { filterVisibleTagihan } from '@/lib/utils/tagihan';
import { PaymentType, PaymentTypeLabels } from '@/types';
import type { Mahasiswa, Tagihan, Angkatan, Semester } from '@/types';
import {
  AlertCircle,
  Users,
  TrendingDown,
  Filter,
  CheckCircle,
  Search,
  FileSpreadsheet,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import ExcelJS from 'exceljs';

interface TunggakanItem {
  mahasiswa: Mahasiswa;
  tagihan: Tagihan;
}

export default function TunggakanPage() {
  const { user, loading: authLoading } = useAuth();
  const [tunggakanList, setTunggakanList] = useState<TunggakanItem[]>([]);
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterAngkatan, setFilterAngkatan] = useState('semua');
  const [filterJenis, setFilterJenis] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

        const [mahasiswaData, angkatanData, unpaidTagihans, activeSemester, semesterList] = await Promise.all([
          getMahasiswaList(),
          getAngkatanList(),
          getAllUnpaidTagihan(),
          getActiveSemester(),
          getSemesterList(),
        ]);

        setAngkatanList(angkatanData);

        // Filter unpaid tagihan: only show those for semesters up to the active one
        const visibleTagihans = filterVisibleTagihan(
          unpaidTagihans,
          activeSemester?.id || null,
          semesterList
        );

        const mahasiswaMap = new Map<string, Mahasiswa>();
        mahasiswaData.forEach((mhs) => {
          mahasiswaMap.set(mhs.id, mhs);
        });

        const tunggakanResults: TunggakanItem[] = [];
        visibleTagihans.forEach((tagihan) => {
          const mhs = mahasiswaMap.get(tagihan.mahasiswaId);
          if (mhs) {
            tunggakanResults.push({ mahasiswa: mhs, tagihan });
          }
        });

        setTunggakanList(tunggakanResults);
      } catch (error) {
        console.error('Error fetching tunggakan data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterAngkatan, filterJenis, searchQuery]);

  // Filtered data
  const filteredData = useMemo(() => {
    return tunggakanList.filter((item) => {
      const matchAngkatan =
        filterAngkatan === 'semua' ||
        item.mahasiswa.angkatanId === filterAngkatan;
      const matchJenis =
        filterJenis === 'semua' ||
        item.tagihan.jenisPembayaran === filterJenis;
      const matchSearch =
        searchQuery === '' ||
        item.mahasiswa.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.mahasiswa.nim.toLowerCase().includes(searchQuery.toLowerCase());

      return matchAngkatan && matchJenis && matchSearch;
    });
  }, [tunggakanList, filterAngkatan, filterJenis, searchQuery]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage]);

  // Summary calculations
  const totalTunggakan = useMemo(() => {
    return filteredData.reduce(
      (sum, item) => sum + (item.tagihan.nominal - item.tagihan.totalDibayar),
      0
    );
  }, [filteredData]);

  const jumlahMahasiswa = useMemo(() => {
    const uniqueIds = new Set(filteredData.map((item) => item.mahasiswa.id));
    return uniqueIds.size;
  }, [filteredData]);

  const rataRataTunggakan = useMemo(() => {
    if (jumlahMahasiswa === 0) return 0;
    return Math.round(totalTunggakan / jumlahMahasiswa);
  }, [totalTunggakan, jumlahMahasiswa]);

  const getRowBgClass = (sisa: number): string => {
    if (sisa > 1_000_000) return 'bg-red-50/50';
    if (sisa > 500_000) return 'bg-amber-50/50';
    return '';
  };

  const getAngkatanLabel = (angkatanId: string): string => {
    const angkatan = angkatanList.find((a) => a.id === angkatanId);
    return angkatan ? angkatan.id : angkatanId;
  };

  const handleExportExcel = async () => {
    if (filteredData.length === 0) {
      toast.error('Tidak ada data untuk diexport');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Data Tunggakan');

      // Add title
      worksheet.mergeCells('A1:G1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'Data Tunggakan Mahasiswa USBR Kampus Bayah';
      titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: '1E3A5F' } };
      titleCell.alignment = { horizontal: 'center' };

      worksheet.addRow([]); // Empty row

      // Table headers
      const headers = ['No', 'NIM', 'Nama Mahasiswa', 'Angkatan', 'Jenis Tunggakan', 'Nominal', 'Sisa Bayar'];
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
        const sisa = item.tagihan.nominal - item.tagihan.totalDibayar;
        const row = worksheet.addRow([
          index + 1,
          item.mahasiswa.nim,
          item.mahasiswa.nama,
          getAngkatanLabel(item.mahasiswa.angkatanId),
          PaymentTypeLabels[item.tagihan.jenisPembayaran] ?? item.tagihan.jenisPembayaran ?? '-',
          item.tagihan.nominal,
          sisa,
        ]);

        row.getCell(1).alignment = { horizontal: 'center' };
        row.getCell(2).font = { name: 'Courier New' };
        row.getCell(4).alignment = { horizontal: 'center' };
        row.getCell(6).numFmt = '"Rp "#,##0';
        row.getCell(7).numFmt = '"Rp "#,##0';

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
      const totalRow = worksheet.addRow(['', '', '', '', '', 'Total Tunggakan:', totalTunggakan]);
      totalRow.getCell(6).font = { name: 'Arial', size: 11, bold: true };
      totalRow.getCell(7).font = { name: 'Arial', size: 11, bold: true, color: { argb: 'DC2626' } };
      totalRow.getCell(7).numFmt = '"Rp "#,##0';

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

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Data_Tunggakan_${new Date().toISOString().slice(0,10)}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Data tunggakan berhasil di-export ke Excel');
    } catch (error) {
      console.error('Error exporting Excel:', error);
      toast.error('Gagal meng-export data tunggakan');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div>
          <div className="h-8 w-48 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-4 w-72 bg-gray-100 rounded-lg animate-pulse mt-2" />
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
        <h1 className="text-2xl font-bold text-gray-900">Data Tunggakan</h1>
        <p className="text-sm text-[#6b7280] mt-1">
          Informasi tunggakan pembayaran mahasiswa
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Tunggakan */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Total Tunggakan
              </p>
              <p className="text-2xl font-bold text-[#dc2626] mt-1">
                {formatRupiah(totalTunggakan)}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-red-50 rounded-xl flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-[#dc2626]" />
            </div>
          </div>
        </div>

        {/* Jumlah Mahasiswa */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Jumlah Mahasiswa
              </p>
              <p className="text-2xl font-bold text-[#d97706] mt-1">
                {jumlahMahasiswa}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-orange-50 rounded-xl flex items-center justify-center">
              <Users className="w-6 h-6 text-[#d97706]" />
            </div>
          </div>
        </div>

        {/* Rata-rata Tunggakan */}
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#6b7280]">
                Rata-rata Tunggakan
              </p>
              <p className="text-2xl font-bold text-[#2563eb] mt-1">
                {formatRupiah(rataRataTunggakan)}
              </p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-[#2563eb]" />
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-[#6b7280]">
            <Filter className="w-4 h-4" />
            <span>Filter:</span>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-1 w-full">
            {/* Search */}
            <div className="relative flex-1 w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Cari NIM atau nama..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] transition-colors"
              />
            </div>

            {/* Angkatan filter */}
            <select
              value={filterAngkatan}
              onChange={(e) => setFilterAngkatan(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] bg-white transition-colors"
            >
              <option value="semua">Semua Angkatan</option>
              {angkatanList.map((angkatan) => (
                <option key={angkatan.id} value={angkatan.id}>
                  {angkatan.id}
                </option>
              ))}
            </select>

            {/* Jenis Pembayaran filter */}
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] bg-white transition-colors"
            >
              <option value="semua">Semua Jenis</option>
              {Object.entries(PaymentTypeLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            
            <div className="sm:ml-auto">
              <button
                onClick={handleExportExcel}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#16a34a] hover:bg-[#15803d] rounded-lg transition-colors cursor-pointer text-center"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Export Excel
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      {filteredData.length === 0 ? (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-12">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4">
              <CheckCircle className="w-8 h-8 text-[#16a34a]" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              Tidak ada data tunggakan
            </h3>
            <p className="text-sm text-[#6b7280]">
              Semua mahasiswa telah memenuhi kewajiban pembayaran
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">
                Daftar Tunggakan
              </h2>
              <span className="text-sm text-[#6b7280]">
                {filteredData.length} data ditemukan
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
                    NIM
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Nama
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Angkatan
                  </th>
                  <th className="text-left text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Jenis Tunggakan
                  </th>
                  <th className="text-right text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Nominal
                  </th>
                  <th className="text-right text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Sisa Bayar
                  </th>
                  <th className="text-center text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3">
                    Status
                  </th>
                  <th className="text-center text-xs font-semibold text-[#6b7280] uppercase tracking-wider px-5 py-3 w-24">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedData.map((item, index) => {
                  const sisaBayar =
                    item.tagihan.nominal - item.tagihan.totalDibayar;
                  const globalIndex = (currentPage - 1) * itemsPerPage + index + 1;
                  return (
                    <tr
                      key={`${item.mahasiswa.id}-${item.tagihan.id}`}
                      className={`hover:bg-gray-50 transition-colors ${getRowBgClass(sisaBayar)}`}
                    >
                      <td className="px-5 py-3.5 text-sm text-gray-500">
                        {globalIndex}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono text-gray-900">
                        {item.mahasiswa.nim}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                        {item.mahasiswa.nama}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-600">
                        {getAngkatanLabel(item.mahasiswa.angkatanId)}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-600">
                        {PaymentTypeLabels[item.tagihan.jenisPembayaran] ?? item.tagihan.jenisPembayaran ?? '-'}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-900 text-right font-medium">
                        {formatRupiah(item.tagihan.nominal)}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-right font-semibold">
                        <span
                          className={
                            sisaBayar > 1_000_000
                              ? 'text-[#dc2626]'
                              : sisaBayar > 500_000
                                ? 'text-[#d97706]'
                                : 'text-gray-900'
                          }
                        >
                          {formatRupiah(sisaBayar)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <StatusBadge status={item.tagihan.status} />
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Link
                          href={`/mahasiswa/${item.mahasiswa.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 hover:text-gray-900 transition-colors"
                        >
                          <Eye size={13} className="shrink-0" />
                          Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Controls */}
      {!loading && filteredData.length > itemsPerPage && (
        <div className="flex items-center justify-between border-t border-gray-100 bg-white px-4 py-3 sm:px-6 mt-4 rounded-xl shadow-sm ring-1 ring-gray-100">
          <div className="flex flex-1 justify-between sm:hidden">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, Math.ceil(filteredData.length / itemsPerPage)))}
              disabled={currentPage === Math.ceil(filteredData.length / itemsPerPage)}
              className="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Selanjutnya
            </button>
          </div>
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-gray-700">
                Menampilkan <span className="font-medium">{(currentPage - 1) * itemsPerPage + 1}</span> sampai{' '}
                <span className="font-medium">
                  {Math.min(currentPage * itemsPerPage, filteredData.length)}
                </span>{' '}
                dari <span className="font-medium">{filteredData.length}</span> data tunggakan
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-md px-3 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <span className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-gray-900 ring-1 ring-inset ring-gray-300 focus:outline-offset-0 bg-white">
                  Halaman {currentPage} dari {Math.ceil(filteredData.length / itemsPerPage)}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, Math.ceil(filteredData.length / itemsPerPage)))}
                  disabled={currentPage === Math.ceil(filteredData.length / itemsPerPage)}
                  className="relative inline-flex items-center rounded-r-md px-3 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer"
                >
                  Selanjutnya
                </button>
              </nav>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
