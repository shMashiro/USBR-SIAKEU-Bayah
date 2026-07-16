import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase URL or Service Role Key');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function recalibrate() {
  console.log('--- RECALIBRATING DATABASE DATA (ALL SEMESTERS) ---');

  // 1. Seed jenis_biaya
  console.log('Seeding jenis_biaya...');
  const jenisBiayaData = [
    { id: 'SPP', nama: 'SPP (Sumbangan Pembinaan Pendidikan)', kategori: 'per_semester' },
    { id: 'REG', nama: 'Registrasi & Kemahasiswaan', kategori: 'per_semester' },
    { id: 'PMB', nama: 'Penerimaan Mahasiswa Baru', kategori: 'one_time_awal' },
    { id: 'PKK', nama: 'PKKMB', kategori: 'one_time_awal' },
    { id: 'DSP', nama: 'Dana Sumbangan Pendidikan', kategori: 'one_time_awal' },
    { id: 'BKM', nama: 'Bakti Karya Mahasiswa / KKN', kategori: 'one_time_akhir' },
    { id: 'PPL', nama: 'PPLK / Kerja Praktik', kategori: 'one_time_akhir' },
    { id: 'SKB', nama: 'SK Bimbingan', kategori: 'one_time_akhir' },
    { id: 'BIM', nama: 'Bimbingan 1 & 2', kategori: 'one_time_akhir' },
    { id: 'SDG', nama: 'Sidang', kategori: 'one_time_akhir' },
    { id: 'WSD', nama: 'Wisuda', kategori: 'one_time_akhir' },
    { id: 'KNV', nama: 'Konversi (Mahasiswa Pindahan)', kategori: 'per_unit' },
    { id: 'SMP', nama: 'Semester Pendek', kategori: 'per_unit' }
  ];

  for (const jb of jenisBiayaData) {
    const { error } = await supabase.from('jenis_biaya').upsert(jb);
    if (error) console.error(`Error upserting jenis_biaya ${jb.id}:`, error);
  }

  // 2. Seed semesters (2020 to 2026)
  console.log('Seeding semesters...');
  const semestersData: any[] = [];
  const years = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
  for (const yr of years) {
    // Ganjil
    semestersData.push({
      id: `${yr}1`,
      label: `${yr}/${yr+1} Ganjil`,
      tahun_ajar: `${yr}/${yr+1}`,
      tipe: 'ganjil',
      start_date: `${yr}-09-01T00:00:00Z`,
      end_date: `${yr+1}-02-28T23:59:59Z`,
      is_active: false
    });
    // Genap
    semestersData.push({
      id: `${yr}2`,
      label: `${yr}/${yr+1} Genap`,
      tahun_ajar: `${yr}/${yr+1}`,
      tipe: 'genap',
      start_date: `${yr+1}-03-01T00:00:00Z`,
      end_date: `${yr+1}-08-31T23:59:59Z`,
      is_active: yr === 2025 // 20252 (2025/2026 Genap) is active!
    });
  }

  for (const sem of semestersData) {
    const { error } = await supabase.from('semester').upsert(sem);
    if (error) console.error(`Error upserting semester ${sem.id}:`, error);
  }

  // 3. Seed tarif_biaya for all angkatan (2020-2025)
  console.log('Seeding tarif_biaya...');
  const { data: angkatans } = await supabase.from('angkatan').select('id');
  if (angkatans) {
    const defaultTarifs: Record<string, number> = {
      SPP: 2000000,
      REG: 300000,
      PMB: 200000,
      PKK: 750000,
      DSP: 2500000,
      BKM: 1000000,
      PPL: 1200000,
      SKB: 500000,
      BIM: 1000000,
      SDG: 850000,
      WSD: 1500000,
      KNV: 150000,
      SMP: 150000
    };

    for (const ang of angkatans) {
      for (const [jenisId, nominal] of Object.entries(defaultTarifs)) {
        // Check if exists
        const { data: existing } = await supabase
          .from('tarif_biaya')
          .select('id')
          .eq('jenis_biaya_id', jenisId)
          .eq('angkatan_id', ang.id)
          .is('jurusan_id', null);

        if (!existing || existing.length === 0) {
          const { error } = await supabase.from('tarif_biaya').insert({
            jenis_biaya_id: jenisId,
            angkatan_id: ang.id,
            jurusan_id: null,
            nominal
          });
          if (error) console.error(`Error inserting tarif ${jenisId} for ${ang.id}:`, error);
        }
      }
    }
  }

  // 4. Generate tagihans for all mahasiswa
  console.log('Generating tagihans for all mahasiswa...');
  const { data: mahasiswas } = await supabase
    .from('mahasiswa')
    .select('id, nim, nama, angkatan_id, is_pindahan, prodi');

  if (!mahasiswas || mahasiswas.length === 0) {
    console.log('No mahasiswa found in database!');
    return;
  }

  console.log(`Found ${mahasiswas.length} mahasiswa. Processing...`);

  // Clear existing tagihans & pembayaran to start fresh and clean
  console.log('Clearing old tagihans, pembayaran, and logs...');
  await supabase.from('tagihan_payment_item').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('pembayaran_item').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('pembayaran').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('tagihan').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('kms_hold').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  const tagihanInserts: any[] = [];
  const kmsHoldInserts: any[] = [];
  const simulatedPayments: any[] = []; // List of payments we will insert later

  const activeSemesterId = '20252';

  for (const mhs of mahasiswas) {
    const entryYear = parseInt(mhs.angkatan_id) || 2025;

    // 4.1. Tagihan Awal (PMB, PKK, DSP)
    // Make them mostly paid (Lunas) if they entered in a past year
    const isPastEntry = entryYear < 2025;
    const initialBills = ['PMB', 'PKK', 'DSP'];
    const initialNominals: Record<string, number> = { PMB: 200000, PKK: 750000, DSP: 2500000 };

    for (const jb of initialBills) {
      // Determine status
      let status = 'belum_bayar';
      let total_dibayar = 0;
      
      if (isPastEntry) {
        // Entered in past -> 100% lunas
        status = 'lunas';
        total_dibayar = initialNominals[jb];
      } else {
        // Current entry (2025) -> randomized
        const rand = Math.random();
        if (rand > 0.4) {
          status = 'lunas';
          total_dibayar = initialNominals[jb];
        } else if (rand > 0.1 && jb === 'DSP') {
          status = 'cicilan';
          total_dibayar = 1000000; // Paid 1jt
        }
      }

      tagihanInserts.push({
        mahasiswa_id: mhs.id,
        semester_id: null,
        jenis_pembayaran: jb,
        label: jb === 'PMB' ? 'Penerimaan Mahasiswa Baru' : jb === 'PKK' ? 'PKKMB' : 'Dana Sumbangan Pendidikan',
        nominal: initialNominals[jb],
        status,
        total_dibayar,
        cicilan_ke: status === 'lunas' ? 1 : status === 'cicilan' ? 1 : 0,
        max_cicilan: 1,
        jenis_biaya_id: jb
      });
    }

    // 4.2. Tagihan per_semester (SPP, REG)
    // Generate for all semesters from entryYear1 up to 20261
    for (const sem of semestersData) {
      if (sem.id < `${entryYear}1`) continue; // Skip semesters before student's entry
      if (sem.id > '20261') continue;        // Stop at Ganjil 2026/2027

      let sppStatus = 'belum_bayar';
      let sppPaid = 0;
      let regStatus = 'belum_bayar';
      let regPaid = 0;

      if (sem.id < activeSemesterId) {
        // Past semesters: mostly paid (Lunas)
        const randSpp = Math.random();
        if (randSpp > 0.05) {
          sppStatus = 'lunas';
          sppPaid = 2000000;
        } else {
          sppStatus = 'belum_bayar';
          sppPaid = 0;
        }

        const randReg = Math.random();
        if (randReg > 0.02) {
          regStatus = 'lunas';
          regPaid = 300000;
        } else {
          regStatus = 'belum_bayar';
          regPaid = 0;
        }
      } else if (sem.id === activeSemesterId) {
        // Active semester: randomized status
        const randSpp = Math.random();
        if (randSpp > 0.7) {
          sppStatus = 'lunas';
          sppPaid = 2000000;
        } else if (randSpp > 0.4) {
          sppStatus = 'cicilan';
          sppPaid = 1000000;
        }

        const randReg = Math.random();
        if (randReg > 0.5) {
          regStatus = 'lunas';
          regPaid = 300000;
        }
      } else {
        // Future semester: 100% unpaid
        sppStatus = 'belum_bayar';
        sppPaid = 0;
        regStatus = 'belum_bayar';
        regPaid = 0;
      }

      tagihanInserts.push({
        mahasiswa_id: mhs.id,
        semester_id: sem.id,
        jenis_pembayaran: 'SPP',
        label: `SPP - ${sem.label}`,
        nominal: 2000000,
        status: sppStatus,
        total_dibayar: sppPaid,
        cicilan_ke: sppStatus === 'lunas' ? 1 : sppStatus === 'cicilan' ? 1 : 0,
        max_cicilan: 5,
        jenis_biaya_id: 'SPP'
      });

      tagihanInserts.push({
        mahasiswa_id: mhs.id,
        semester_id: sem.id,
        jenis_pembayaran: 'REG',
        label: `Registrasi & Kemahasiswaan - ${sem.label}`,
        nominal: 300000,
        status: regStatus,
        total_dibayar: regPaid,
        cicilan_ke: regStatus === 'lunas' ? 1 : 0,
        max_cicilan: 1,
        jenis_biaya_id: 'REG'
      });

      // Add KMS holds for semesters
      kmsHoldInserts.push({
        mahasiswa_id: mhs.id,
        semester_id: sem.id,
        status: regStatus === 'lunas' ? 'released' : 'open'
      });
    }

    // 4.3. If Pindahan, KNV tagihan
    if (mhs.is_pindahan) {
      const rand = Math.random();
      const status = rand > 0.6 ? 'lunas' : rand > 0.3 ? 'cicilan' : 'belum_bayar';
      const total_dibayar = status === 'lunas' ? 3000000 : status === 'cicilan' ? 1500000 : 0;

      tagihanInserts.push({
        mahasiswa_id: mhs.id,
        semester_id: null,
        jenis_pembayaran: 'KNV',
        label: 'Konversi SKS (20 SKS)',
        nominal: 3000000,
        sks_jumlah: 20,
        status,
        total_dibayar,
        cicilan_ke: status === 'lunas' ? 1 : status === 'cicilan' ? 1 : 0,
        max_cicilan: 1,
        jenis_biaya_id: 'KNV'
      });
    }
  }

  // Bulk insert tagihans in chunks of 500
  console.log(`Inserting ${tagihanInserts.length} tagihans...`);
  for (let i = 0; i < tagihanInserts.length; i += 500) {
    const chunk = tagihanInserts.slice(i, i + 500);
    const { error } = await supabase.from('tagihan').insert(chunk);
    if (error) console.error(`Error inserting tagihan chunk at ${i}:`, error);
  }

  // Bulk insert KMS holds in chunks of 500
  console.log(`Inserting ${kmsHoldInserts.length} KMS holds...`);
  for (let i = 0; i < kmsHoldInserts.length; i += 500) {
    const chunk = kmsHoldInserts.slice(i, i + 500);
    const { error } = await supabase.from('kms_hold').insert(chunk);
    if (error) console.error(`Error inserting kms_hold chunk at ${i}:`, error);
  }

  // 5. Simulate some Payments (Pembayaran) to make Dashboard lively
  console.log('Simulating payment transactions...');
  const { data: tagihans } = await supabase
    .from('tagihan')
    .select('id, nominal, total_dibayar, mahasiswa_id, jenis_pembayaran, label, status')
    .eq('status', 'lunas')
    .limit(400); // Take 400 lunas tagihans to generate payment transactions

  const { data: admins } = await supabase.from('admins').select('id, nama').limit(1);
  const admin = admins && admins.length > 0 ? admins[0] : { id: '00000000-0000-0000-0000-000000000000', nama: 'System Admin' };

  if (tagihans && tagihans.length > 0) {
    // Group by student
    const mhsTagihansMap = new Map<string, any[]>();
    for (const t of tagihans) {
      if (!mhsTagihansMap.has(t.mahasiswa_id)) {
        mhsTagihansMap.set(t.mahasiswa_id, []);
      }
      mhsTagihansMap.get(t.mahasiswa_id)!.push(t);
    }

    const mhsIds = Array.from(mhsTagihansMap.keys());
    let paymentCount = 0;

    for (let i = 0; i < Math.min(mhsIds.length, 50); i++) { // Generate 50 transaction events
      const mhsId = mhsIds[i];
      const mhsBills = mhsTagihansMap.get(mhsId)!;
      const { data: mhsInfo } = await supabase.from('mahasiswa').select('nama, nim').eq('id', mhsId).single();

      if (!mhsInfo) continue;

      const date = new Date();
      date.setDate(date.getDate() - Math.floor(Math.random() * 90)); // Random date in last 90 days
      
      const notaId = `SMP_${date.getDate()}${date.getMonth() + 1}${date.getFullYear().toString().slice(-2)}_00000${paymentCount}`;
      
      // Calculate total amount in this transaction
      let totalNominal = 0;
      const payItems: any[] = [];

      for (const t of mhsBills.slice(0, 2)) {
        totalNominal += t.total_dibayar;
        payItems.push({
          tagihanId: t.id,
          jenisPembayaran: t.jenis_pembayaran,
          label: t.label,
          nominal: t.total_dibayar
        });
      }

      if (totalNominal === 0) continue;

      // Insert pembayaran
      const { data: pemDoc, error: pemError } = await supabase
        .from('pembayaran')
        .insert({
          nota_id: notaId,
          mahasiswa_id: mhsId,
          mahasiswa_nama: mhsInfo.nama,
          mahasiswa_nim: mhsInfo.nim,
          semester_id: null,
          admin_id: admin.id,
          admin_nama: admin.nama,
          tanggal_input: date.toISOString(),
          total_nominal: totalNominal,
          status: 'aktif',
          created_at: date.toISOString()
        })
        .select('id')
        .single();

      if (pemError) {
        console.error('Error inserting simulated pembayaran:', pemError);
        continue;
      }

      const pembayaranId = pemDoc.id;

      // Create items
      const paymentItemInserts = payItems.map(item => ({
        pembayaran_id: pembayaranId,
        tagihan_id: item.tagihanId,
        jenis_pembayaran: item.jenisPembayaran,
        label: item.label,
        nominal: item.nominal
      }));

      const tagihanPaymentItemInserts = payItems.map(item => ({
        tagihan_id: item.tagihanId,
        pembayaran_id: pembayaranId,
        nominal: item.nominal,
        created_at: date.toISOString()
      }));

      await supabase.from('pembayaran_item').insert(paymentItemInserts);
      await supabase.from('tagihan_payment_item').insert(tagihanPaymentItemInserts);

      paymentCount++;
    }
    console.log(`Simulated ${paymentCount} pembayaran transactions successfully.`);
  }

  console.log('--- RECALIBRATION COMPLETE ---');
}

recalibrate().catch(console.error);
