import * as xlsx from 'xlsx';
import * as path from 'path';

const file = path.resolve(process.cwd(), 'drive-download-20260714T045416Z-1-001/Salinan Salinan [2025] DATA KEUANGAN MAHASISWA.xlsx');

const workbook = xlsx.readFile(file);
console.log('Sheet Names:', workbook.SheetNames);

for (const sheetName of workbook.SheetNames) {
  const worksheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json<any[]>(worksheet, { header: 1 });
  
  console.log(`\nSheet: ${sheetName}`);
  
  // Find header row (usually contains "NIM" and "NAMA")
  let headerRowIdx = -1;
  let nimColIdx = -1;
  let namaColIdx = -1;
  
  for (let i = 0; i < Math.min(15, data.length); i++) {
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
    console.log('  Could not find NIM and NAMA headers');
    continue;
  }

  console.log(`  Header row index: ${headerRowIdx}, NIM Col: ${nimColIdx}, NAMA Col: ${namaColIdx}`);
  
  let validNimCount = 0;
  let emptyNimCount = 0;
  const samples: any[] = [];

  for (let i = headerRowIdx + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || !Array.isArray(row)) continue;

    const nim = row[nimColIdx]?.toString().trim();
    const nama = row[namaColIdx]?.toString().trim();

    if (nama && nama.length > 2) {
      if (!nim || nim.length <= 5 || nim.toUpperCase() === 'NIM' || nim === '-') {
        emptyNimCount++;
        samples.push({ index: i, nim, nama });
      } else {
        validNimCount++;
      }
    }
  }

  console.log(`  Valid NIM: ${validNimCount}, Empty/Invalid NIM: ${emptyNimCount}`);
  if (samples.length > 0) {
    console.log('  Samples of missing/invalid NIM:', samples.slice(0, 10));
  }
}
