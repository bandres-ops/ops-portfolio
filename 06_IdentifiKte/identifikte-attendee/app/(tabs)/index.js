import { theme } from '../../utils/theme';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ActivityIndicator, Dimensions, ScrollView, RefreshControl } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../../context/AuthContext';
import { useEventContext } from '../../context/EventContext';
import api from '../../utils/api';
import { Wallet } from 'lucide-react-native';

const { width } = Dimensions.get('window');

export default function WalletScreen() {
  const { user } = useAuth();
  const { selectedEventId } = useEventContext();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [balance, setBalance] = useState(0);

  const fetchBalance = useCallback(async () => {
    if (!selectedEventId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const response = await api.get(`/api/attendee/profile/wallet/cashless/${selectedEventId}/balance`);
      setBalance(parseFloat(response.data.data.balance || 0));
    } catch (error) {
      console.error('Error fetching balance:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedEventId]);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchBalance();
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.brand.primary} />
      </View>
    );
  }

  if (!selectedEventId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyState}>
          <Wallet size={48} color={theme.colors.border.primary} />
          <Text style={styles.emptyTitle}>Selecciona un evento</Text>
          <Text style={styles.emptySubtitle}>Ve a la pestaña Eventos y selecciona uno para ver tu billetera digital.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // QR value can be simply the attendee's user ID for the scanner to charge
  const qrValue = user?.id || 'invalid';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.header}>
          <Text style={styles.greeting}>Hola, {user?.full_name?.split(' ')[0]}</Text>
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
              color={theme.colors.text.primary}
              backgroundColor="white"
            />
          </View>
          <Text style={styles.qrCodeText}>Tu código de pago seguro</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background.primary,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 24,
    paddingTop: 16,
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.colors.text.primary,
  },
  subtitle: {
    fontSize: 16,
    color: theme.colors.text.muted,
    marginTop: 4,
  },
  balanceCard: {
    marginHorizontal: 24,
    backgroundColor: theme.colors.text.onBrand,
    borderRadius: 20,
    padding: 24,
    shadowColor: theme.colors.text.onBrand,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  balanceLabel: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  balanceAmount: {
    color: theme.colors.text.primary,
    fontSize: 36,
    fontWeight: 'bold',
  },
  qrContainer: {
    margin: 24,
    marginTop: 32,
    backgroundColor: theme.colors.surface.primary,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    shadowColor: theme.colors.text.onBrand,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 4,
  },
  qrInstruction: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.text.primary,
    marginBottom: 24,
  },
  qrWrapper: {
    padding: 16,
    backgroundColor: theme.colors.surface.primary,
    borderRadius: 16,
    shadowColor: theme.colors.text.onBrand,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  qrCodeText: {
    marginTop: 24,
    fontSize: 14,
    color: theme.colors.text.muted,
    textAlign: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.text.muted,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: theme.colors.text.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
});
