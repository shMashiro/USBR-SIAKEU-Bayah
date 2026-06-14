const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('../keuangan-usbr-bayah-firebase-adminsdk-fbsvc-ac9bb68670.json');

initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();

async function run() {
  console.log('--- Admins Collection ---');
  const adminsSnap = await db.collection('admins').get();
  adminsSnap.forEach(doc => {
    console.log(`UID: ${doc.id}, Nama: ${doc.data().nama}, Status: ${doc.data().status}`);
  });

  console.log('\n--- Mahasiswa Collection ---');
  const mhsSnap = await db.collection('mahasiswa').get();
  mhsSnap.forEach(doc => {
    console.log(`ID: ${doc.id}, NIM: ${doc.data().nim}, Nama: ${doc.data().nama}, Prodi: ${doc.data().prodi}`);
  });

  console.log('\n--- Tagihan Collection ---');
  const tagihanSnap = await db.collection('tagihan').get();
  tagihanSnap.forEach(doc => {
    console.log(`ID: ${doc.id}, MahasiswaID: ${doc.data().mahasiswaId}, Jenis: ${doc.data().jenisPembayaran}, Nominal: ${doc.data().nominal}, Status: ${doc.data().status}`);
  });

  console.log('\n--- Pembayaran Collection ---');
  const pemSnap = await db.collection('pembayaran').get();
  pemSnap.forEach(doc => {
    console.log(`ID: ${doc.id}, NotaID: ${doc.data().notaId}, MahasiswaID: ${doc.data().mahasiswaId}, Status: ${doc.data().status}, Items: ${JSON.stringify(doc.data().items)}`);
  });
}

run().catch(console.error);
