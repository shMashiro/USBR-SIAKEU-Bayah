import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { getActiveSemester, getSemesterList } from './semester';
import { countMahasiswaAktif } from './mahasiswa';
import type { Pembayaran, Tagihan } from '@/types';
import { PaymentTypeLabels } from '@/types';
import { safeToDate } from '@/lib/utils/date';
import { filterVisibleTagihan } from '@/lib/utils/tagihan';

export interface DashboardStats {
  totalTunggakan: number;
  pemasukanBulanIni: number;
  potensiPendapatan: number;
  mahasiswaAktif: number;
  activeSemesterLabel: string;
  pembayaran6Bulan: { bulan: string; nominal: number }[];
  tunggakanPerJenis: { name: string; value: number }[];
  recentActivity: Pembayaran[];
  lastUpdated: string | null;
}

// ============================================================
// Stats cache document path: /stats/dashboard
// ============================================================

const STATS_DOC_PATH = 'stats';
const STATS_DOC_ID = 'dashboard';
const STALE_MINUTES = 15; // Consider cache stale after 15 minutes

function shouldRefreshStats(lastUpdated: Date): boolean {
  const now = new Date();
  // Create a Date object for today at 14:01
  const today1401 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 1, 0, 0);

  if (now.getTime() >= today1401.getTime()) {
    // If past 14:01 today, cache must have been updated after 14:01 today.
    return lastUpdated.getTime() < today1401.getTime();
  } else {
    // If before 14:01 today, the most recent 14:01 was yesterday.
    const yesterday1401 = new Date(today1401.getTime() - 24 * 60 * 60 * 1000);
    return lastUpdated.getTime() < yesterday1401.getTime();
  }
}

/**
 * Get dashboard stats from precomputed cache (1 read).
 * Stats are only refreshed if they are stale (haven't been updated since the last 14:01 WIB occurrence).
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const statsRef = doc(db, STATS_DOC_PATH, STATS_DOC_ID);
    const statsSnap = await getDoc(statsRef);

    if (statsSnap.exists()) {
      const cached = statsSnap.data();
      const lastUpdated = cached.lastUpdated
        ? safeToDate(cached.lastUpdated)
        : null;

      // Check if cache was updated after the most recent 14:01 occurrence
      const isFresh = lastUpdated ? !shouldRefreshStats(lastUpdated) : false;

      const stats: DashboardStats = {
        totalTunggakan: cached.totalTunggakan ?? 0,
        pemasukanBulanIni: cached.pemasukanBulanIni ?? 0,
        potensiPendapatan: cached.potensiPendapatan ?? 0,
        mahasiswaAktif: cached.mahasiswaAktif ?? 0,
        activeSemesterLabel: cached.activeSemesterLabel ?? 'Belum Dikonfigurasi',
        pembayaran6Bulan: cached.pembayaran6Bulan ?? [],
        tunggakanPerJenis: cached.tunggakanPerJenis ?? [],
        recentActivity: cached.recentActivity ?? [],
        lastUpdated: lastUpdated ? lastUpdated.toISOString() : null,
      };

      // If stale, trigger background refresh (non-blocking)
      if (!isFresh) {
        updateDashboardStats().catch(console.error);
      }

      return stats;
    }
  } catch (err) {
    console.error('Error reading cached dashboard stats:', err);
  }

  // No cache found — do a full compute
  return updateDashboardStats();
}

/**
 * Full recompute of dashboard statistics.
 * Reads all tagihan + pembayaran, then writes result to /stats/dashboard.
 * This is the EXPENSIVE operation — only called when cache is stale or forced.
 */
export async function updateDashboardStats(): Promise<DashboardStats> {
  const [activeSemester, semesterList] = await Promise.all([
    getActiveSemester(),
    getSemesterList(),
  ]);
  const mhsAktif = await countMahasiswaAktif();

  const activeSemesterId = activeSemester?.id || null;

  // 1. Get all tagihan for calculating total tunggakan & total potential revenue
  const tagihanSnap = await getDocs(collection(db, 'tagihan'));
  const allTagihan = tagihanSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Tagihan));

  // Filter to only visible tagihan (exclude future semester bills)
  const visibleTagihan = filterVisibleTagihan(allTagihan, activeSemesterId, semesterList);

  let totalTunggakan = 0;
  let totalPotensi = 0;
  const tunggakanMap: Record<string, number> = {};

  visibleTagihan.forEach((data) => {
    const sisa = data.nominal - data.totalDibayar;

    // Sum potential revenue: only unpaid amount (sisa) for the active semester
    if (data.semesterId === activeSemesterId && data.status !== 'lunas') {
      totalPotensi += sisa;
    }

    if (data.status !== 'lunas') {
      totalTunggakan += sisa;

      // Group by payment type with human-readable label
      const jenis = data.jenisPembayaran || 'Lainnya';
      const label = (PaymentTypeLabels as Record<string, string>)[jenis] ?? jenis;
      tunggakanMap[label] = (tunggakanMap[label] || 0) + sisa;
    }
  });

  const tunggakanPerJenis = Object.entries(tunggakanMap).map(([name, value]) => ({
    name,
    value,
  }));

  // 2. Get Pemasukan Bulan Ini
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const pembayaranBulanIniQuery = query(
    collection(db, 'pembayaran'),
    where('tanggalInput', '>=', Timestamp.fromDate(startOfMonth))
  );
  const pemBulanIniSnap = await getDocs(pembayaranBulanIniQuery);
  const pemasukanBulanIni = pemBulanIniSnap.docs
    .map((d) => d.data() as Pembayaran)
    .filter((p) => p.status === 'aktif')
    .reduce((sum, p) => sum + (p.totalNominal || 0), 0);

  // 3. Pemasukan 6 Bulan Terakhir
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const pem6BulanQuery = query(
    collection(db, 'pembayaran'),
    where('tanggalInput', '>=', Timestamp.fromDate(sixMonthsAgo)),
    orderBy('tanggalInput', 'asc')
  );
  const pem6BulanSnap = await getDocs(pem6BulanQuery);

  // Initialize last 6 months with 0
  const monthlyData: Record<string, number> = {};
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = `${monthNames[d.getMonth()]} ${d.getFullYear().toString().slice(-2)}`;
    monthlyData[label] = 0;
  }

  pem6BulanSnap.docs.forEach((d) => {
    const data = d.data() as Pembayaran;
    if (data.status !== 'aktif') return; // Filter active only in memory to avoid Firestore composite index
    const date = safeToDate(data.tanggalInput);
    if (!date) return;
    const label = `${monthNames[date.getMonth()]} ${date.getFullYear().toString().slice(-2)}`;
    if (monthlyData[label] !== undefined) {
      monthlyData[label] += data.totalNominal || 0;
    }
  });

  const pembayaran6Bulan = Object.entries(monthlyData).map(([bulan, nominal]) => ({
    bulan,
    nominal,
  }));

  // 4. Recent Activity (Last 5 transactions)
  const recentQuery = query(
    collection(db, 'pembayaran'),
    orderBy('createdAt', 'desc'),
    limit(5)
  );
  const recentSnap = await getDocs(recentQuery);
  const recentActivity = recentSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  } as Pembayaran));

  const lastUpdated = new Date().toISOString();

  const stats: DashboardStats = {
    totalTunggakan,
    pemasukanBulanIni,
    potensiPendapatan: totalPotensi,
    mahasiswaAktif: mhsAktif,
    activeSemesterLabel: activeSemester ? activeSemester.label : 'Belum Dikonfigurasi',
    pembayaran6Bulan,
    tunggakanPerJenis,
    recentActivity,
    lastUpdated,
  };

  // Write precomputed stats to Firestore cache document
  try {
    await setDoc(doc(db, STATS_DOC_PATH, STATS_DOC_ID), {
      ...stats,
      lastUpdated: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    console.error('Failed to write dashboard stats cache:', err);
  }

  return stats;
}
