import {
  collection,
  getDocs,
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
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [activeSemester, semesterList] = await Promise.all([
    getActiveSemester(),
    getSemesterList(),
  ]);
  const mhsAktif = await countMahasiswaAktif();

  const activeSemesterId = activeSemester?.id || null;

  // 1. Get all tagihan for calculating total tunggakan & total potential revenue
  const tagihanSnap = await getDocs(collection(db, 'tagihan'));
  const allTagihan = tagihanSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Tagihan));

  // Filter to only visible tagihan (exclude future semester bills)
  const visibleTagihan = filterVisibleTagihan(allTagihan, activeSemesterId, semesterList);

  let totalTunggakan = 0;
  let totalPotensi = 0;
  const tunggakanMap: Record<string, number> = {};

  visibleTagihan.forEach((data) => {
    const sisa = data.nominal - data.totalDibayar;
    
    // Sum total potentials
    totalPotensi += data.nominal;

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
    .map((doc) => doc.data() as Pembayaran)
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

  pem6BulanSnap.docs.forEach((doc) => {
    const data = doc.data() as Pembayaran;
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
  const recentActivity = recentSnap.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  } as Pembayaran));

  return {
    totalTunggakan,
    pemasukanBulanIni,
    potensiPendapatan: totalPotensi,
    mahasiswaAktif: mhsAktif,
    activeSemesterLabel: activeSemester ? activeSemester.label : 'Belum Dikonfigurasi',
    pembayaran6Bulan,
    tunggakanPerJenis,
    recentActivity,
  };
}
