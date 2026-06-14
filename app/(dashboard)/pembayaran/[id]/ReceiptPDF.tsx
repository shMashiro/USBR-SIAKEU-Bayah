import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { Pembayaran } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

const styles = StyleSheet.create({
  page: {
    padding: 24,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#334155',
  },
  header: {
    borderBottomWidth: 2,
    borderBottomColor: '#1e3a5f',
    paddingBottom: 6,
    marginBottom: 10,
    textAlign: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1e3a5f',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 8,
    color: '#64748b',
    marginTop: 2,
  },
  titleKwitansi: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginVertical: 6,
    textTransform: 'uppercase',
  },
  metaContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    padding: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  metaColumn: {
    flexDirection: 'column',
    gap: 2,
  },
  metaRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  metaLabel: {
    width: 60,
    color: '#64748b',
    fontWeight: 'bold',
  },
  metaValue: {
    color: '#0f172a',
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    fontWeight: 'bold',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    padding: 5,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    padding: 5,
  },
  colNo: { width: '8%', textAlign: 'center' },
  colJenis: { width: '22%' },
  colLabel: { width: '45%' },
  colNominal: { width: '25%', textAlign: 'right' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 6,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  totalLabel: {
    fontWeight: 'bold',
    marginRight: 15,
  },
  totalValue: {
    fontWeight: 'bold',
    color: '#1e3a5f',
  },
  catatanBox: {
    padding: 6,
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 10,
  },
  catatanTitle: {
    fontWeight: 'bold',
    color: '#64748b',
    marginBottom: 2,
  },
  catatanText: {
    color: '#334155',
    lineHeight: 1.3,
  },
  footerSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  statusStampBatal: {
    borderWidth: 2,
    borderColor: '#ef4444',
    color: '#ef4444',
    borderRadius: 4,
    padding: 6,
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    alignSelf: 'flex-start',
    transform: 'rotate(-5deg)',
    marginTop: 5,
  },
  signatureBox: {
    width: 150,
    textAlign: 'center',
  },
  signatureTitle: {
    color: '#64748b',
    marginBottom: 30,
  },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    paddingTop: 4,
    fontWeight: 'bold',
    color: '#0f172a',
  },
});

interface ReceiptPDFProps {
  pembayaran: Pembayaran;
}

export function ReceiptDocument({ pembayaran }: ReceiptPDFProps) {
  const isBatal = pembayaran.status === 'dibatalkan';
  
  return (
    <Document>
      <Page size="A5" orientation="landscape" style={styles.page}>
        {/* Kop Surat */}
        <View style={styles.header}>
          <Text style={styles.title}>USBR KAMPUS BAYAH</Text>
          <Text style={styles.subtitle}>Sistem Informasi Keuangan (SIAKEU) - USBR Bayah, Banten</Text>
        </View>

        {/* Title */}
        <Text style={styles.titleKwitansi}>Kwitansi Pembayaran Resmi</Text>

        {/* Metadata */}
        <View style={styles.metaContainer}>
          <View style={styles.metaColumn}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Nota ID</Text>
              <Text style={styles.metaValue}>:  {pembayaran.notaId}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Tanggal</Text>
              <Text style={styles.metaValue}>
                :  {(() => {
                    const d = safeToDate(pembayaran.tanggalInput);
                    return d ? format(d, 'dd MMMM yyyy', { locale: localeId }) : '-';
                  })()}
              </Text>
            </View>
          </View>

          <View style={styles.metaColumn}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Nama</Text>
              <Text style={styles.metaValue}>:  {pembayaran.mahasiswaNama}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>NIM</Text>
              <Text style={styles.metaValue}>:  {pembayaran.mahasiswaNIM}</Text>
            </View>
          </View>
        </View>

        {/* Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.colNo, { fontWeight: 'bold' }]}>No</Text>
            <Text style={[styles.colJenis, { fontWeight: 'bold' }]}>Jenis</Text>
            <Text style={[styles.colLabel, { fontWeight: 'bold' }]}>Deskripsi</Text>
            <Text style={[styles.colNominal, { fontWeight: 'bold', textAlign: 'right' }]}>Nominal</Text>
          </View>

          {pembayaran.items.map((item, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.colNo}>{index + 1}</Text>
              <Text style={styles.colJenis}>{item.jenisPembayaran}</Text>
              <Text style={styles.colLabel}>{item.label}</Text>
              <Text style={styles.colNominal}>{formatRupiah(item.nominal)}</Text>
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TOTAL PEMBAYARAN:</Text>
            <Text style={styles.totalValue}>{formatRupiah(pembayaran.totalNominal)}</Text>
          </View>
        </View>

        {/* Catatan if any */}
        {pembayaran.catatan && (
          <View style={styles.catatanBox}>
            <Text style={styles.catatanTitle}>Catatan:</Text>
            <Text style={styles.catatanText}>{pembayaran.catatan}</Text>
          </View>
        )}

        {/* Footer & Signature */}
        <View style={styles.footerSection} wrap={false}>
          <View>
            {isBatal && (
              <Text style={styles.statusStampBatal}>BATAL</Text>
            )}
          </View>

          <View style={styles.signatureBox}>
            <Text style={styles.signatureTitle}>Penerima (Kasir/Admin),</Text>
            <View style={{ height: 25 }} />
            <Text style={styles.signatureLine}>{pembayaran.adminNama}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
