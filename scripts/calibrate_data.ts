import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as xlsx from 'xlsx';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  console.log('--- Wiping Billing Data ---');
  await supabase.from('tagihan_payment_item').delete().neq('id', 'dummy');
  await supabase.from('pembayaran_item').delete().neq('id', 'dummy');
  await supabase.from('pembayaran').delete().neq('id', 'dummy');
  await supabase.from('tagihan').delete().neq('id', 'dummy');
  await supabase.from('kms_hold').delete().neq('id', 'dummy');

  console.log('--- Ensuring Semesters 2020 - 2026 ---');
  const years = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
  for (const year of years) {
    const y1 = year;
    const y2 = year + 1;
    await supabase.from('semester').upsert([
      { id: `${y1}1`, label: `${y1}/${y2} Ganjil`, tahun_ajar: `${y1}/${y2}`, tipe: 'ganjil', start_date: new Date(`${y1}-09-01`).toISOString(), end_date: new Date(`${y2}-02-28`).toISOString(), is_active: false },
      { id: `${y1}2`, label: `${y1}/${y2} Genap`, tahun_ajar: `${y1}/${y2}`, tipe: 'genap', start_date: new Date(`${y2}-03-01`).toISOString(), end_date: new Date(`${y2}-08-31`).toISOString(), is_active: (year === 2025) }
    ], { onConflict: 'id' });
  }

  // Active semester is 20252 (2025/2026 Genap) -> current date is July 2026

  console.log('--- Parsing Angkatan 2025 Excel ---');
  const file = 'Salinan Salinan [2025] DATA KEUANGAN MAHASISWA.xlsx';
  const folder = path.join(process.cwd(), 'drive-download-20260714T045416Z-1-001');
  const workbook = xlsx.readFile(path.join(folder, file));
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json<any[]>(sheet, { header: 1 });
  
  const { data: existingMhs } = await supabase.from('mahasiswa').select('nim');
  const existingNims = new Set(existingMhs?.map(m => m.nim));

  let tempNimCounter = 1;
  const newMahasiswa = [];

  for (let i = 2; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length === 0) continue;
    
    let nim = String(row[1] || '').trim();
    let nama = String(row[3] || '').trim();
    
    // In case column shifts
    if (!nama && typeof row[1] === 'string' && typeof row[3] === 'undefined') {
       // sometimes names are elsewhere
       continue;
    }

    if (!nama || nama.includes('PEMBAYARAN') || nama.includes('SPP')) continue;

    if (!nim || nim.toLowerCase() === 'undefined' || nim === '') {
      nim = `TEMP2025-${String(tempNimCounter++).padStart(3, '0')}`;
    }

    if (!existingNims.has(nim)) {
      newMahasiswa.push({
        nim,
        nama,
        prodi: 'PGSD',
        angkatan_id: '2025',
        status_mahasiswa: 'aktif',
        is_pindahan: false
      });
      existingNims.add(nim);
    }
  }

  if (newMahasiswa.length > 0) {
    console.log(`Inserting ${newMahasiswa.length} missing 2025 students...`);
    await supabase.from('mahasiswa').insert(newMahasiswa);
  }

  console.log('--- Generating Bills & Transactions ---');
  const { data: allMahasiswa } = await supabase.from('mahasiswa').select('*');
  const { data: admin } = await supabase.from('admins').select('id, nama').limit(1).single();
  const adminId = admin?.id || 'admin-dummy-id';
  const adminNama = admin?.nama || 'Admin Sistem';

  if (!allMahasiswa) return;

  const tagihanBatch = [];
  const pembayaranBatch = [];
  const pItemBatch = [];
  
  let notaCounter = 1000;

  for (const mhs of allMahasiswa) {
    const mhsYear = parseInt(mhs.angkatan_id, 10);
    
    // 1. Awal Masuk
    tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: null, jenis_pembayaran: 'PMB', label: 'PMB', nominal: 300000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 1 });
    tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: null, jenis_pembayaran: 'PKK', label: 'PKKMB', nominal: 1000000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 1 });
    tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: null, jenis_pembayaran: 'DSP', label: 'DSP', nominal: 2500000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 1 });

    // 2. Semesteran
    // Max 8 semesters
    for (let sem = 1; sem <= 8; sem++) {
       const yearOffset = Math.floor((sem - 1) / 2);
       const semYear = mhsYear + yearOffset;
       const tipe = sem % 2 === 1 ? 1 : 2; // 1 = Ganjil, 2 = Genap
       const semId = `${semYear}${tipe}`;
       const semLabel = sem % 2 === 1 ? 'Ganjil' : 'Genap';
       
       if (semYear > 2025 || (semYear === 2025 && tipe === 2 && sem > 8)) {
           // Future beyond active limit for this script's scope
       }
       
       if (semYear <= 2025) {
         tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: semId, jenis_pembayaran: 'REG', label: `Registrasi & Kemahasiswaan ${semYear}/${semYear+1} ${semLabel}`, nominal: 300000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 1 });
         tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: semId, jenis_pembayaran: 'SPP', label: `SPP ${semYear}/${semYear+1} ${semLabel}`, nominal: 2800000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 5 });
       }
    }

    // 3. Akhir
    if (mhsYear <= 2022) { // 2020, 2021, 2022 probably at akhir
       tagihanBatch.push({ mahasiswa_id: mhs.id, semester_id: null, jenis_pembayaran: 'WSD', label: 'Wisuda', nominal: 3000000, status: 'belum_bayar', total_dibayar: 0, cicilan_ke: 0, max_cicilan: 1 });
    }
  }

  console.log(`Inserting ${tagihanBatch.length} tagihan records...`);
  // Insert in chunks of 500
  for (let i = 0; i < tagihanBatch.length; i += 500) {
     await supabase.from('tagihan').insert(tagihanBatch.slice(i, i + 500));
  }

  // Generate some payments
  console.log('Fetching generated tagihan for payments...');
  const { data: allTagihan } = await supabase.from('tagihan').select('id, mahasiswa_id, nominal, jenis_pembayaran');
  
  if (allTagihan) {
     const updates = [];
     for (const tag of allTagihan) {
         // Randomly pay some bills
         if (Math.random() > 0.4) {
             const mhs = allMahasiswa.find(m => m.id === tag.mahasiswa_id);
             if (!mhs) continue;

             const isPartial = tag.jenis_pembayaran === 'SPP' && Math.random() > 0.5;
             const amount = isPartial ? tag.nominal / 2 : tag.nominal;
             const status = isPartial ? 'cicilan' : 'lunas';

             updates.push({ id: tag.id, status, total_dibayar: amount, cicilan_ke: isPartial ? 1 : (tag.jenis_pembayaran === 'SPP' ? 5 : 1) });
             
             const payId = crypto.randomUUID();
             notaCounter++;
             pembayaranBatch.push({
                 id: payId,
                 nota_id: `INV_${new Date().getFullYear()}_${notaCounter}`,
                 mahasiswa_id: mhs.id,
                 mahasiswa_nama: mhs.nama,
                 mahasiswa_nim: mhs.nim,
                 semester_id: null,
                 admin_id: adminId,
                 admin_nama: adminNama,
                 tanggal_input: new Date().toISOString(),
                 total_nominal: amount,
                 status: 'aktif'
             });

             pItemBatch.push({
                 tagihan_id: tag.id,
                 pembayaran_id: payId,
                 nominal: amount
             });
         }
     }

     console.log(`Updating ${updates.length} tagihan status...`);
     for (let i = 0; i < updates.length; i += 500) {
        await supabase.from('tagihan').upsert(updates.slice(i, i + 500));
     }

     console.log(`Inserting ${pembayaranBatch.length} pembayaran records...`);
     for (let i = 0; i < pembayaranBatch.length; i += 500) {
        await supabase.from('pembayaran').insert(pembayaranBatch.slice(i, i + 500));
     }
     for (let i = 0; i < pItemBatch.length; i += 500) {
        await supabase.from('tagihan_payment_item').insert(pItemBatch.slice(i, i + 500));
     }
  }

  // Status updates
  console.log('--- Updating Mahasiswa Status ---');
  for (const mhs of allMahasiswa) {
     const mhsYear = parseInt(mhs.angkatan_id, 10);
     if (mhsYear <= 2022) {
         // Has passed 8 semesters (2020 -> 2024 is 8 semesters). We are in 2026. So 2020, 2021, 2022 have passed 8 semesters.
         // Let's check if they paid wisuda
         const { data: wsd } = await supabase.from('tagihan').select('status').eq('mahasiswa_id', mhs.id).eq('jenis_pembayaran', 'WSD').single();
         if (wsd && wsd.status === 'lunas') {
             await supabase.from('mahasiswa').update({ status_mahasiswa: 'lulus' }).eq('id', mhs.id);
         } else {
             await supabase.from('mahasiswa').update({ status_mahasiswa: 'tambah_semester' }).eq('id', mhs.id);
         }
     }
  }

  console.log('Done Calibration!');
}

run().catch(console.error);
