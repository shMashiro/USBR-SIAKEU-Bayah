import * as xlsx from 'xlsx';
import * as path from 'path';
import * as fs from 'fs';

const folder = path.join(process.cwd(), 'drive-download-20260714T045416Z-1-001');
const file = 'Salinan Salinan [2025] DATA KEUANGAN MAHASISWA.xlsx';

console.log(`\n--- Reading ${file} ---`);
const workbook = xlsx.readFile(path.join(folder, file));
const sheetName = workbook.SheetNames[0];
const sheet = workbook.Sheets[sheetName];
const data = xlsx.utils.sheet_to_json(sheet, { header: 1 });
for (let i = 0; i < 20; i++) {
  console.log(`Row ${i}:`, data[i]);
}
