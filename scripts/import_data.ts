import { createClient } from '@supabase/supabase-js';
import * as xlsx from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase URL or Service Role Key');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);
const dirPath = path.resolve(process.cwd(), 'drive-download-20260714T045416Z-1-001');

async function importData() {
  console.log('Starting data import from Excel files...');

  const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.xlsx') && !f.startsWith('~'));
  
  for (const file of files) {
    console.log(`Processing file: ${file}`);
    const filePath = path.join(dirPath, file);
    
    // Extract year (angkatan) from filename e.g., "[2020] DATA KEUANGAN..."
    const match = file.match(/\[(\d{4})\]/);
    if (!match) {
      console.warn(`Could not determine angkatan year from filename: ${file}`);
      continue;
    }
    
    const tahunMasuk = match[1];
    const angkatanId = tahunMasuk;
    
    // Upsert Angkatan
    const { error: angkatanError } = await supabase
      .from('angkatan')
      .upsert({
        id: angkatanId,
        nama_angkatan: `Angkatan ${tahunMasuk}`,
        tahun_masuk: tahunMasuk,
        biaya: {} // Default empty JSON for now, or populate with defaults
      });

    if (angkatanError) {
      console.error(`Error inserting angkatan ${angkatanId}:`, angkatanError);
      continue;
    }

    const workbook = xlsx.readFile(filePath);
    
    for (const sheetName of workbook.SheetNames) {
      console.log(`  Processing sheet: ${sheetName}`);
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json<any[]>(worksheet, { header: 1 });
      
      const isLanjutan = sheetName.toLowerCase().includes('lanjutan');
      const prodiMatch = sheetName.toUpperCase().match(/(PGSD|PAUD|PG PAUD|PG-PAUD|PJKR|PENJAS)/);
      let prodi = prodiMatch ? prodiMatch[1] : 'PGSD';
      if (prodi === 'PG PAUD' || prodi === 'PG-PAUD') prodi = 'PAUD';

      // Find header row (usually contains "NIM" and "NAMA")
      let headerRowIdx = -1;
      let nimColIdx = -1;
      let namaColIdx = -1;
      
      for (let i = 0; i < Math.min(10, data.length); i++) {
        const row = data[i];
        if (Array.isArray(row)) {
          nimColIdx = row.findIndex(c => typeof c === 'string' && c.toUpperCase() === 'NIM');
          namaColIdx = row.findIndex(c => typeof c === 'string' && c.toUpperCase() === 'NAMA');
          
          if (nimColIdx !== -1 && namaColIdx !== -1) {
            headerRowIdx = i;
            break;
          }
        }
      }

      if (headerRowIdx === -1) {
        console.warn(`    Could not find NIM and NAMA headers in sheet ${sheetName}`);
        continue;
      }

      let insertedCount = 0;
      
      // We process rows after the header.
      for (let i = headerRowIdx + 1; i < data.length; i++) {
        const row = data[i];
        if (!row || !Array.isArray(row)) continue;

        let nim = row[nimColIdx]?.toString().trim();
        const nama = row[namaColIdx]?.toString().trim();

        if (nama && nama.length > 2 && nama.toUpperCase() !== 'NAMA') {
          const isInvalidNim = !nim || nim.length < 3 || nim.toUpperCase() === 'NIM' || nim === '-';
          if (isInvalidNim) {
            const cleanSheetName = sheetName.replace(/[^a-zA-Z0-9]/g, '');
            nim = `TEMP-${angkatanId}-${cleanSheetName}-${i}`;
          }

          const { error: mhsError } = await supabase
            .from('mahasiswa')
            .upsert({
              nim,
              nama,
              prodi,
              angkatan_id: angkatanId,
              status_mahasiswa: 'aktif',
              is_pindahan: isLanjutan,
            }, { onConflict: 'nim' });

            if (mhsError) {
              console.error(`    Error inserting Mahasiswa ${nim}:`, mhsError);
            } else {
              insertedCount++;
            }
        }
      }
      
      console.log(`    Imported ${insertedCount} mahasiswa from sheet ${sheetName}`);
    }
  }

  console.log('Import complete!');
}

importData().catch(console.error);
