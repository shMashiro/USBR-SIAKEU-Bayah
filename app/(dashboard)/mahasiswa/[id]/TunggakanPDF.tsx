import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { Mahasiswa, Tagihan } from '@/types';
import { PaymentTypeLabels } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';

const styles = StyleSheet.create({
  page: {
    padding: 30,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#334155',
  },
  header: {
    borderBottomWidth: 2,
    borderBottomColor: '#1e3a5f',
    paddingBottom: 8,
    marginBottom: 15,
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1e3a5f',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 9,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 2,
  },
  reportTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 15,
  },
  infoContainer: {
    marginBottom: 15,
    padding: 10,
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  infoLabel: {
    width: 100,
    color: '#64748b',
    fontWeight: 'bold',
  },
  infoValue: {
    color: '#0f172a',
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 15,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#1e3a5f',
    fontWeight: 'bold',
    color: '#ffffff',
    padding: 6,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    padding: 6,
  },
  colNo: { width: '4%', textAlign: 'center' },
  colJenis: { width: '18%' },
  colLabel: { width: '28%' },
  colNominal: { width: '12%', textAlign: 'right' },
  colDibayar: { width: '12%', textAlign: 'right' },
  colSisa: { width: '12%', textAlign: 'right' },
  colStatus: { width: '14%', textAlign: 'center' },
  summarySection: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
    paddingRight: 10,
  },
  summaryLabel: {
    fontWeight: 'bold',
    color: '#64748b',
    marginRight: 10,
  },
  summaryValue: {
    fontWeight: 'bold',
    color: '#b91c1c',
  },
});

interface TunggakanPDFProps {
  mahasiswa: Mahasiswa;
  tagihanList: Tagihan[];
}

export function TunggakanDocument({ mahasiswa, tagihanList }: TunggakanPDFProps) {
  const totalSisa = tagihanList.reduce((sum, t) => sum + (t.nominal - t.totalDibayar), 0);

  const getStatusText = (tagihan: Tagihan) => {
    if (tagihan.status === 'lunas') return 'Lunas';
    if (tagihan.status === 'cicilan' && tagihan.cicilanKe !== null && tagihan.maxCicilan !== null) {
      return `Cicilan ${tagihan.cicilanKe}/${tagihan.maxCicilan}`;
    }
    if (tagihan.status === 'cicilan') return 'Cicilan';
    return 'Belum Bayar';
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Kop Surat */}
        <View style={styles.header}>
          <Text style={styles.title}>USBR KAMPUS BAYAH</Text>
          <Text style={styles.subtitle}>Sistem Informasi Keuangan (SIAKEU) - USBR Bayah, Banten</Text>
        </View>

        {/* Title */}
        <Text style={styles.reportTitle}>Daftar Tunggakan Mahasiswa</Text>

        {/* Info Mahasiswa */}
        <View style={styles.infoContainer}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Nama Mahasiswa</Text>
            <Text style={styles.infoValue}>:  {mahasiswa.nama}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>NIM</Text>
            <Text style={styles.infoValue}>:  {mahasiswa.nim}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Program Studi</Text>
            <Text style={styles.infoValue}>:  {mahasiswa.prodi}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Angkatan</Text>
            <Text style={styles.infoValue}>:  {mahasiswa.angkatanId}</Text>
          </View>
        </View>

        {/* Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.colNo}>No</Text>
            <Text style={styles.colJenis}>Jenis</Text>
            <Text style={styles.colLabel}>Label</Text>
            <Text style={styles.colNominal}>Nominal</Text>
            <Text style={styles.colDibayar}>Dibayar</Text>
            <Text style={styles.colSisa}>Sisa</Text>
            <Text style={styles.colStatus}>Status</Text>
          </View>

          {tagihanList.map((tagihan, index) => {
            const sisa = tagihan.nominal - tagihan.totalDibayar;
            const jenisLabel = PaymentTypeLabels[tagihan.jenisPembayaran] ?? tagihan.jenisPembayaran;
            return (
              <View key={tagihan.id || index} style={styles.tableRow}>
                <Text style={styles.colNo}>{index + 1}</Text>
                <Text style={styles.colJenis}>{jenisLabel}</Text>
                <Text style={styles.colLabel}>{tagihan.label}</Text>
                <Text style={styles.colNominal}>{formatRupiah(tagihan.nominal)}</Text>
                <Text style={styles.colDibayar}>{formatRupiah(tagihan.totalDibayar)}</Text>
                <Text style={styles.colSisa}>{formatRupiah(sisa)}</Text>
                <Text style={styles.colStatus}>{getStatusText(tagihan)}</Text>
              </View>
            );
          })}
        </View>

        {/* Summary */}
        <View style={styles.summarySection}>
          <Text style={styles.summaryLabel}>TOTAL TUNGGAKAN:</Text>
          <Text style={styles.summaryValue}>{formatRupiah(totalSisa)}</Text>
        </View>
      </Page>
    </Document>
  );
}
