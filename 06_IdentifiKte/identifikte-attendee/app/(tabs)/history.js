import { theme } from '../../utils/theme';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ActivityIndicator, FlatList, RefreshControl } from 'react-native';
import { useEventContext } from '../../context/EventContext';
import api from '../../utils/api';
import { History, ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react-native';

export default function HistoryScreen() {
  const { selectedEventId } = useEventContext();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTransactions = useCallback(async () => {
    if (!selectedEventId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const response = await api.get(`/api/attendee/profile/wallet/cashless/${selectedEventId}/transactions`);
      setTransactions(response.data.data || []);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedEventId]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTransactions();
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
          <History size={48} color={theme.colors.border.primary} />
          <Text style={styles.emptyTitle}>Selecciona un evento</Text>
          <Text style={styles.emptySubtitle}>Ve a la pestaña Eventos y selecciona uno para ver tu historial de transacciones.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const renderTransaction = ({ item }) => {
    // Assuming TOPUP is positive/incoming, and SPEND is negative/outgoing
    const isTopup = item.type === 'TOPUP';
    
    return (
      <View style={styles.transactionCard}>
        <View style={[styles.iconContainer, isTopup ? styles.iconTopup : styles.iconSpend]}>
          {isTopup ? (
            <ArrowDownLeft size={24} color="#16A34A" />
          ) : (
            <ArrowUpRight size={24} color="#DC2626" />
          )}
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.transactionTitle}>
            {isTopup ? 'Recarga de Saldo' : 'Consumo (Comercio)'}
          </Text>
          <View style={styles.dateRow}>
            <Clock size={12} color={theme.colors.text.muted} />
            <Text style={styles.transactionDate}>
              {new Date(item.created_at).toLocaleString('es-AR')}
            </Text>
          </View>
        </View>
        <View style={styles.amountContainer}>
          <Text style={[styles.transactionAmount, isTopup ? styles.amountPositive : styles.amountNegative]}>
            {isTopup ? '+' : '-'}${Math.abs(parseFloat(item.amount)).toLocaleString('es-AR')}
          </Text>
          <Text style={styles.statusText}>{item.reference_id === 'PENDING' ? 'Pendiente' : 'Aprobado'}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={renderTransaction}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <History size={48} color={theme.colors.border.primary} />
            <Text style={styles.emptyTitle}>Sin movimientos</Text>
            <Text style={styles.emptySubtitle}>Aún no has realizado recargas ni consumos en este evento.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background.primary,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContainer: {
    padding: 16,
    gap: 12,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface.primary,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border.subtle,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  iconTopup: {
    backgroundColor: theme.colors.brand.soft,
  },
  iconSpend: {
    backgroundColor: '#FEE2E2',
  },
  transactionInfo: {
    flex: 1,
  },
  transactionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.text.primary,
    marginBottom: 4,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  transactionDate: {
    fontSize: 12,
    color: theme.colors.text.muted,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  amountPositive: {
    color: '#16A34A',
  },
  amountNegative: {
    color: theme.colors.text.primary,
  },
  statusText: {
    fontSize: 12,
    color: theme.colors.text.muted,
    marginTop: 4,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 60,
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
