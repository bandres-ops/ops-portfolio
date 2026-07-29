import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, ActivityIndicator } from 'react-native';
import { Store, PlusCircle, Calendar, History } from 'lucide-react-native';

const MOCK_TRANSACTIONS = [
  {
    id: '1',
    type: 'purchase',
    amount: -1500,
    vendorName: 'Hamburguesas Carlitos',
    date: '2026-07-28T20:30:00Z',
  },
  {
    id: '2',
    type: 'purchase',
    amount: -800,
    vendorName: 'Bebidas Refresh',
    date: '2026-07-28T19:45:00Z',
  },
  {
    id: '3',
    type: 'topup',
    amount: 5000,
    vendorName: 'Mercado Pago (Recarga)',
    date: '2026-07-28T18:00:00Z',
  },
];

export default function HistoryScreen() {
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    // Simulando carga de datos desde el backend
    setTimeout(() => {
      setTransactions(MOCK_TRANSACTIONS);
      setLoading(false);
    }, 1000);
  }, []);

  const renderItem = ({ item }) => {
    const isTopup = item.type === 'topup';
    
    return (
      <View style={styles.transactionCard}>
        <View style={[styles.iconBox, isTopup ? styles.iconBoxTopup : styles.iconBoxPurchase]}>
          {isTopup ? (
            <PlusCircle size={24} color="#16A34A" />
          ) : (
            <Store size={24} color="#2563EB" />
          )}
        </View>
        
        <View style={styles.transactionInfo}>
          <Text style={styles.vendorName}>{item.vendorName}</Text>
          <View style={styles.dateWrapper}>
            <Calendar size={14} color="#64748B" />
            <Text style={styles.dateText}>
              {new Date(item.date).toLocaleString('es-AR', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </Text>
          </View>
        </View>
        
        <Text style={[styles.amount, isTopup ? styles.amountPositive : styles.amountNegative]}>
          {isTopup ? '+' : ''}${Math.abs(item.amount).toLocaleString('es-AR')}
        </Text>
      </View>
    );
  };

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
        <Text style={styles.title}>Historial de Movimientos</Text>
        <Text style={styles.subtitle}>Tus últimas recargas y consumos</Text>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <History size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>Sin movimientos</Text>
            <Text style={styles.emptyDesc}>No has realizado recargas ni consumos aún.</Text>
          </View>
        }
      />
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
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 15,
    color: '#64748B',
  },
  listContainer: {
    padding: 16,
    gap: 12,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  iconBoxTopup: {
    backgroundColor: '#DCFCE7',
  },
  iconBoxPurchase: {
    backgroundColor: '#EFF6FF',
  },
  transactionInfo: {
    flex: 1,
  },
  vendorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 4,
  },
  dateWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 13,
    color: '#64748B',
    textTransform: 'capitalize',
  },
  amount: {
    fontSize: 18,
    fontWeight: '700',
  },
  amountPositive: {
    color: '#16A34A',
  },
  amountNegative: {
    color: '#0F172A',
  },
  emptyState: {
    padding: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#334155',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
});
