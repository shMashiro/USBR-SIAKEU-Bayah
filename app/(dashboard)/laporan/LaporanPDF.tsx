import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { Pembayaran } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import { format } from 'date-fns';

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
  colNo: { width: '6%', textAlign: 'center' },
  colNota: { width: '22%' },
  colTanggal: { width: '16%' },
  colNama: { width: '28%' },
  colNim: { width: '14%' },
  colTotal: { width: '14%', textAlign: 'right' },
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
    color: '#1e3a5f',
  },
});

interface LaporanPDFProps {
  data: Pembayaran[];
  bulan: string;
  tahun: number;
  total: number;
}

export function LaporanDocument({ data, bulan, tahun, total }: LaporanPDFProps) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Kop Surat */}
        <View style={styles.header}>
          <Text style={styles.title}>USBR KAMPUS BAYAH</Text>
          <Text style={styles.subtitle}>Sistem Informasi Keuangan (SIAKEU) - USBR Bayah, Banten</Text>
        </View>

        {/* Title */}
        <Text style={styles.reportTitle}>Laporan Pemasukan Keuangan - Periode {bulan} {tahun}</Text>

        {/* Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.colNo}>No</Text>
            <Text style={styles.colNota}>Nota ID</Text>
            <Text style={styles.colTanggal}>Tanggal</Text>
            <Text style={styles.colNama}>Nama Mahasiswa</Text>
            <Text style={styles.colNim}>NIM</Text>
            <Text style={styles.colTotal}>Nominal</Text>
          </View>

          {data.map((item, index) => {
            const dateObj = safeToDate(item.tanggalInput);
            const dateStr = dateObj ? format(dateObj, 'dd/MM/yyyy') : '-';
            return (
              <View key={item.id || index} style={styles.tableRow}>
                <Text style={styles.colNo}>{index + 1}</Text>
                <Text style={styles.colNota}>{item.notaId}</Text>
                <Text style={styles.colTanggal}>{dateStr}</Text>
                <Text style={styles.colNama}>{item.mahasiswaNama}</Text>
                <Text style={styles.colNim}>{item.mahasiswaNIM}</Text>
                <Text style={styles.colTotal}>{formatRupiah(item.totalNominal)}</Text>
              </View>
            );
          })}
        </View>

        {/* Summary */}
        <View style={styles.summarySection}>
          <Text style={styles.summaryLabel}>TOTAL PEMASUKAN PERIODE:</Text>
          <Text style={styles.summaryValue}>{formatRupiah(total)}</Text>
        </View>
      </Page>
    </Document>
  );
}
