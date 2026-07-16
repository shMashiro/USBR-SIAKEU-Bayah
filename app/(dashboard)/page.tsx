'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import {
  AlertCircle,
  TrendingUp,
  DollarSign,
  Users,
  BarChart3,
  PieChart as PieIcon,
  Activity,
  Plus,
  Info,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { SkeletonText } from '@/components/ui/LoadingSkeleton';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatRupiah, formatRupiahShort } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import { getDashboardStats, updateDashboardStats, type DashboardStats } from '@/lib/supabase/services/dashboard';

// Recharts components
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

const CHART_COLORS = ['#1e3a5f', '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];

/* ------------------------------------------------------------------ */
/*  Summary card                                                      */
/* ------------------------------------------------------------------ */

interface SummaryCardProps {
  icon: React.ReactNode;
  label: string;
  accentColor: string;
  accentBg: string;
  value?: number;
  isCurrency?: boolean;
  loading: boolean;
}

function SummaryCard({
  icon,
  label,
  accentColor,
  accentBg,
  value = 0,
  isCurrency = false,
  loading,
}: SummaryCardProps) {
  const displayValue = useMemo(() => {
    if (loading) return null;
    return isCurrency ? formatRupiah(value) : value.toLocaleString('id-ID');
  }, [value, isCurrency, loading]);

  return (
    <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${accentBg}`}>
          <span className={accentColor}>{icon}</span>
        </div>
      </div>
      <div className="mt-4">
        <p className="text-xs font-medium text-muted uppercase tracking-wide">{label}</p>
        {loading ? (
          <div className="mt-1.5">
            <SkeletonText width="65%" />
          </div>
        ) : (
          <p className="text-lg font-bold text-gray-900 mt-1 transition-all">{displayValue}</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Dashboard page                                                    */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    async function loadStats() {
      try {
        setLoading(true);
        const data = await getDashboardStats();
        setStats(data);
      } catch (error) {
        console.error('Error loading dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await updateDashboardStats();
      setStats(data);
    } catch (error) {
      console.error('Error refreshing dashboard stats:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 animate-fade-in">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">
            Ringkasan informasi keuangan terkini
          </p>
        </div>
        <div className="flex items-center gap-3">
          {stats?.lastUpdated && (
            <span className="text-xs text-muted hidden sm:inline">
              Diperbarui: {new Date(stats.lastUpdated).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
            </span>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-secondary shadow-sm ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-50 transition-all"
            title="Perbarui statistik sekarang"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Memperbarui...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Active semester banner */}
      <div className="flex items-center gap-3 rounded-lg bg-secondary/10 px-4 py-3 text-sm animate-fade-in">
        <Info size={18} className="text-secondary shrink-0" aria-hidden="true" />
        <p className="text-secondary font-medium">
          Semester aktif:{' '}
          {loading ? (
            <span className="inline-block h-4 w-24 bg-blue-100 rounded animate-pulse" />
          ) : stats ? (
            <span className="font-bold text-[#1e3a5f] bg-[#1e3a5f]/10 px-2 py-0.5 rounded ml-1">
              {stats.activeSemesterLabel}
            </span>
          ) : (
            <span className="text-secondary/70 ml-1">(belum dikonfigurasi)</span>
          )}
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total Tunggakan Aktif"
          icon={<AlertCircle size={20} />}
          accentColor="text-danger"
          accentBg="bg-red-50"
          value={stats?.totalTunggakan}
          isCurrency={true}
          loading={loading}
        />
        <SummaryCard
          label="Pemasukan Bulan Ini"
          icon={<DollarSign size={20} />}
          accentColor="text-success"
          accentBg="bg-green-50"
          value={stats?.pemasukanBulanIni}
          isCurrency={true}
          loading={loading}
        />
        <SummaryCard
          label="Potensi Pendapatan"
          icon={<TrendingUp size={20} />}
          accentColor="text-secondary"
          accentBg="bg-blue-50"
          value={stats?.potensiPendapatan}
          isCurrency={true}
          loading={loading}
        />
        <SummaryCard
          label="Jumlah Mahasiswa Aktif"
          icon={<Users size={20} />}
          accentColor="text-purple-600"
          accentBg="bg-purple-50"
          value={stats?.mahasiswaAktif}
          isCurrency={false}
          loading={loading}
        />
      </div>

      {/* Charts section */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Monthly Income Chart */}
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 size={18} className="text-[#1e3a5f]" />
            <h3 className="text-sm font-semibold text-gray-900">Pemasukan 6 Bulan Terakhir</h3>
          </div>
          <div className="h-64 w-full">
            {loading || !mounted ? (
              <div className="flex h-full items-center justify-center bg-gray-50 rounded-lg animate-pulse">
                <span className="text-sm text-gray-400">Memuat grafik...</span>
              </div>
            ) : stats && stats.pembayaran6Bulan.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.pembayaran6Bulan} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="bulan" tickLine={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(val) => formatRupiahShort(val)}
                    tickLine={false}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(val: any) => [formatRupiah(Number(val || 0)), 'Pemasukan']}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                  />
                  <Bar dataKey="nominal" fill="#1e3a5f" radius={[4, 4, 0, 0]} maxBarSize={45} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center bg-gray-50 border border-dashed border-gray-200 rounded-lg text-sm text-gray-400">
                Belum ada data pemasukan
              </div>
            )}
          </div>
        </div>

        {/* Arrears by Type Chart */}
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <div className="flex items-center gap-2 mb-4">
            <PieIcon size={18} className="text-indigo-600" />
            <h3 className="text-sm font-semibold text-gray-900">Tunggakan per Jenis Pembayaran</h3>
          </div>
          <div className="h-64 w-full flex items-center justify-center">
            {loading || !mounted ? (
              <div className="flex h-full w-full items-center justify-center bg-gray-50 rounded-lg animate-pulse">
                <span className="text-sm text-gray-400">Memuat grafik...</span>
              </div>
            ) : stats && stats.tunggakanPerJenis.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.tunggakanPerJenis}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    outerRadius={65}
                  >
                    {stats.tunggakanPerJenis.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [formatRupiah(Number(val || 0)), 'Total Tunggakan']}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                  />
                  <Legend
                    layout="horizontal"
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '10px', lineHeight: '16px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gray-50 border border-dashed border-gray-200 rounded-lg text-sm text-gray-400">
                Tidak ada data tunggakan aktif
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent activity */}
      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
        <div className="flex items-center gap-2 mb-4">
          <Activity size={18} className="text-muted" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-gray-900">Aktivitas Transaksi Terbaru</h3>
        </div>

        {loading ? (
          <div className="space-y-3 py-4">
            <div className="h-10 w-full bg-gray-100 rounded animate-pulse" />
            <div className="h-10 w-full bg-gray-100 rounded animate-pulse" />
            <div className="h-10 w-full bg-gray-100 rounded animate-pulse" />
          </div>
        ) : stats && stats.recentActivity.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left font-medium text-gray-500 bg-gray-50/50">
                  <th className="px-4 py-2 w-32">Nota ID</th>
                  <th className="px-4 py-2">Mahasiswa</th>
                  <th className="px-4 py-2">Tanggal</th>
                  <th className="px-4 py-2 text-right">Nominal</th>
                  <th className="px-4 py-2 text-center">Status</th>
                  <th className="px-4 py-2 text-right w-16">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {stats.recentActivity.map((activity) => (
                  <tr key={activity.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-[#1e3a5f]">{activity.notaId}</td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-gray-900">{activity.mahasiswaNama}</p>
                        <p className="text-xs text-muted font-mono">{activity.mahasiswaNIM}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {(() => {
                        const d = safeToDate(activity.tanggalInput);
                        return d ? format(d, 'dd MMMM yyyy', { locale: localeId }) : '-';
                      })()}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">
                      {formatRupiah(activity.totalNominal)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={activity.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/pembayaran/${activity.id}`}
                        className="inline-flex items-center gap-0.5 text-xs font-semibold text-secondary hover:underline"
                      >
                        Detail
                        <ChevronRight size={12} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Activity size={36} className="text-gray-200 mb-2" aria-hidden="true" />
            <p className="text-sm text-muted">Belum ada aktivitas transaksi</p>
          </div>
        )}
      </div>

      {/* Quick action FAB */}
      <Link
        href="/pembayaran/input"
        className="
          fixed bottom-6 right-6 z-40
          flex items-center gap-2 rounded-full bg-secondary px-5 py-3
          text-sm font-semibold text-white shadow-lg
          hover:bg-secondary/90 active:scale-95
          transition-all duration-200
        "
        aria-label="Input Pembayaran"
      >
        <Plus size={18} aria-hidden="true" />
        <span className="hidden sm:inline">Input Pembayaran</span>
      </Link>
    </div>
  );
}
