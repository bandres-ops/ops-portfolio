import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, ActivityIndicator, Alert, Linking, ScrollView } from 'react-native';
import { useEventContext } from '../../context/EventContext';
import api from '../../utils/api';
import { PlusCircle, Wallet, CreditCard } from 'lucide-react-native';

const PREDEFINED_AMOUNTS = [5000, 10000, 20000];

export default function TopupScreen() {
  const { selectedEventId } = useEventContext();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  const handleTopup = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      Alert.alert('Monto inválido', 'Por favor, ingresa un monto válido mayor a 0.');
      return;
    }

    if (!selectedEventId) {
      Alert.alert('Error', 'No has seleccionado un evento.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post(`/api/attendee/profile/wallet/cashless/${selectedEventId}/topup`, {
        amount: numAmount
      });

      const { paymentPreference } = response.data.data;
      
      // Mercado Pago usually returns init_point or sandbox_init_point
      // The backend should ideally pass checkoutUrl directly
      const url = paymentPreference?.checkoutUrl || paymentPreference?.init_point || paymentPreference?.sandbox_init_point;

      if (url) {
        // Open the URL in the device's default browser for the best security and UX
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'No se pudo generar el link de pago.');
      }
    } catch (error) {
      console.error('Error in topup:', error);
      Alert.alert('Error', 'Hubo un problema al intentar procesar la recarga.');
    } finally {
      setLoading(false);
      setAmount('');
    }
  };

  if (!selectedEventId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyState}>
          <Wallet size={48} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>Selecciona un evento</Text>
          <Text style={styles.emptySubtitle}>Ve a la pestaña Eventos y selecciona uno para recargar tu billetera digital.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Recargar Saldo</Text>
          <Text style={styles.subtitle}>Agrega dinero a tu billetera para comprar comida y bebida sin usar efectivo.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Ingresa el monto a recargar</Text>
          <View style={styles.inputContainer}>
            <Text style={styles.currencySymbol}>$</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              editable={!loading}
            />
          </View>

          <View style={styles.presetContainer}>
            {PREDEFINED_AMOUNTS.map((preset) => (
              <TouchableOpacity
                key={preset}
                style={styles.presetButton}
                onPress={() => setAmount(preset.toString())}
                disabled={loading}
              >
                <Text style={styles.presetText}>${preset.toLocaleString('es-AR')}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.infoBox}>
            <CreditCard size={20} color="#22c55e" />
            <Text style={styles.infoText}>
              Serás redirigido a Mercado Pago para completar la transacción de forma 100% segura.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleTopup}
          disabled={loading || !amount}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Recargar ${amount ? parseFloat(amount).toLocaleString('es-AR') : '0'}</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 24,
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#64748B',
    lineHeight: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 4,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 20,
    height: 72,
    marginBottom: 24,
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#0F172A',
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 36,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  presetContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  presetButton: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 12,
    borderRadius: 12,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#DCFCE7', // Tailwind green-100
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#166534', // Tailwind green-800
    lineHeight: 20,
  },
  footer: {
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  button: {
    backgroundColor: '#000000',
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#94A3B8',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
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
    color: '#475569',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
});
