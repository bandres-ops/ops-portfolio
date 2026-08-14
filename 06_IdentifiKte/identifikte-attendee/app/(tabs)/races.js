import { theme } from '../../utils/theme';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ActivityIndicator, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useEventContext } from '../../context/EventContext';
import api from '../../utils/api';
import { Trophy, ChevronRight, Calendar } from 'lucide-react-native';

export default function RacesScreen() {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useAuth();
  const { setSelectedEventId } = useEventContext();
  const router = useRouter();

  const fetchHistory = async () => {
    try {
      const response = await api.get('/api/attendee/profile/history');
      const hist = response.data.data.history || [];
      // Filter out events or just map them, history contains registrations with event details
      setRegistrations(hist);
    } catch (error) {
      console.error('Error fetching history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchHistory();
  };

  const handleSelectEvent = (eventId) => {
    setSelectedEventId(eventId);
    router.navigate('/(tabs)/'); // Go to wallet
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.brand.primary} />
      </View>
    );
  }

  const renderRegistration = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => handleSelectEvent(item.event_id)}
      activeOpacity={0.7}
    >
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <Text style={styles.eventName}>{item.event_name}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.status === 'paid' ? 'Inscrito' : item.status}</Text>
          </View>
        </View>
        
        <View style={styles.detailsRow}>
          <Calendar size={16} color={theme.colors.text.muted} />
          <Text style={styles.detailsText}>{new Date(item.created_at).toLocaleDateString('es-AR')}</Text>
        </View>

        <View style={styles.actionRow}>
          <Text style={styles.actionText}>Abrir Billetera Cashless</Text>
          <ChevronRight size={18} color={theme.colors.text.onBrand} />
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.greeting}>Hola, {user?.full_name}</Text>
        <Text style={styles.subtitle}>Tus eventos e hitos</Text>
      </View>

      <FlatList
        data={registrations}
        keyExtractor={(item) => item.id}
        renderItem={renderRegistration}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Trophy size={48} color={theme.colors.border.primary} />
            <Text style={styles.emptyTitle}>Aún no tienes eventos</Text>
            <Text style={styles.emptySubtitle}>Inscríbete en tu primer evento para ver tus logros y acceder a tu billetera.</Text>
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
  header: {
    padding: 24,
    backgroundColor: theme.colors.surface.primary,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border.subtle,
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
  listContainer: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: theme.colors.surface.primary,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border.subtle,
    overflow: 'hidden',
  },
  cardContent: {
    padding: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  eventName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.text.primary,
    flex: 1,
    marginRight: 12,
  },
  badge: {
    backgroundColor: theme.colors.brand.soft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    color: theme.colors.brand.active,
    fontSize: 12,
    fontWeight: '600',
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  detailsText: {
    color: theme.colors.text.muted,
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: theme.colors.surface.elevated,
    paddingTop: 16,
  },
  actionText: {
    color: theme.colors.text.onBrand,
    fontSize: 14,
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    marginTop: 40,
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
