import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ActivityIndicator, Dimensions } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

const { width } = Dimensions.get('window');

export default function WalletScreen() {
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState(0);
  const [qrValue, setQrValue] = useState('demo-qr-id-1234');

  useEffect(() => {
    // Simulando carga de datos desde el backend
    setTimeout(() => {
      setBalance(4500);
      setLoading(false);
    }, 1000);
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.greeting}>Hola, Asistente</Text>
        <Text style={styles.subtitle}>Esta es tu Billetera Digital</Text>
      </View>

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Saldo Disponible</Text>
        <Text style={styles.balanceAmount}>${balance.toLocaleString('es-AR')}</Text>
      </View>

      <View style={styles.qrContainer}>
        <Text style={styles.qrInstruction}>Muestra este código para pagar</Text>
        <View style={styles.qrWrapper}>
          <QRCode
            value={qrValue}
            size={width * 0.65}
            color="#0F172A"
            backgroundColor="white"
          />
        </View>
        <Text style={styles.qrCodeText}>{qrValue}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 24,
    paddingTop: 32,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 16,
    color: '#64748B',
    marginTop: 4,
  },
  balanceCard: {
    backgroundColor: '#2563EB',
    marginHorizontal: 24,
    borderRadius: 16,
    padding: 24,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    alignItems: 'center',
  },
  balanceLabel: {
    color: '#BFDBFE',
    fontSize: 14,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  balanceAmount: {
    color: 'white',
    fontSize: 48,
    fontWeight: '800',
    marginTop: 8,
  },
  qrContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 32,
    backgroundColor: 'white',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 4,
  },
  qrInstruction: {
    fontSize: 16,
    color: '#475569',
    marginBottom: 24,
    fontWeight: '500',
  },
  qrWrapper: {
    padding: 24,
    backgroundColor: 'white',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
  },
  qrCodeText: {
    marginTop: 24,
    fontSize: 14,
    color: '#94A3B8',
    fontFamily: 'monospace',
    letterSpacing: 2,
  },
});
