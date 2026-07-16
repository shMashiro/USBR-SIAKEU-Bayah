import * as xlsx from 'xlsx';
import * as path from 'path';

const file = path.resolve(process.cwd(), 'drive-download-20260714T045416Z-1-001/Salinan Salinan [2024] DATA KEUANGAN ANGKATAN USBR.xlsx');

const workbook = xlsx.readFile(file);
const sheetName = workbook.SheetNames[0];
const worksheet = workbook.Sheets[sheetName];

const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
console.log('Sheet Name:', sheetName);
console.log('Headers (Row 1):', data[0]);
console.log('Row 2:', data[1]);
console.log('Row 3:', data[2]);
console.log('Row 4:', data[3]);
