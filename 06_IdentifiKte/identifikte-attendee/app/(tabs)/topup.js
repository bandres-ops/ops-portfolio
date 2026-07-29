import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import * as Linking from 'expo-linking';
import { CreditCard, Banknote } from 'lucide-react-native';

const PRESET_AMOUNTS = [1000, 2000, 5000, 10000];

export default function TopupScreen() {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  const handleTopup = async () => {
    const numAmount = parseInt(amount.replace(/\D/g, ''), 10);
    if (!numAmount || numAmount < 500) {
      Alert.alert('Monto Inválido', 'El monto mínimo de recarga es de $500.');
      return;
    }

    setLoading(true);
    try {
      // Simular llamada al backend para obtener link de pago
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Mock Mercado Pago link (en producción usaría el `init_point` que devuelve la API)
      const mockInitPoint = `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=mock-pref-id-${numAmount}`;
      
      Alert.alert(
        'Redirección a Mercado Pago',
        'Serás redirigido a la pasarela de pagos. Tu saldo se actualizará automáticamente una vez completado el pago.',
        [
          { text: 'Cancelar', style: 'cancel', onPress: () => setLoading(false) },
          { 
            text: 'Ir a pagar', 
            onPress: () => {
              Linking.openURL(mockInitPoint);
              setLoading(false);
              setAmount('');
            }
          }
        ]
      );
    } catch (error) {
      setLoading(false);
      Alert.alert('Error', 'Hubo un problema al inicializar el pago.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <CreditCard size={32} color="#2563EB" />
        </View>
        <Text style={styles.title}>Recargar Saldo</Text>
        <Text style={styles.subtitle}>Carga dinero a tu pulsera para consumir en el evento sin hacer filas.</Text>
      </View>

      <View style={styles.formContainer}>
        <Text style={styles.label}>¿Cuánto deseas recargar?</Text>
        <View style={styles.inputWrapper}>
          <Text style={styles.currencySymbol}>$</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            placeholder="0"
            value={amount}
            onChangeText={setAmount}
            maxLength={6}
          />
        </View>

        <View style={styles.presetsGrid}>
          {PRESET_AMOUNTS.map((preset) => (
            <TouchableOpacity 
              key={preset} 
              style={styles.presetButton}
              onPress={() => setAmount(preset.toString())}
            >
              <Text style={styles.presetText}>${preset.toLocaleString('es-AR')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity 
          style={[styles.payButton, loading && styles.payButtonDisabled]} 
          onPress={handleTopup}
          disabled={loading || !amount}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.payButtonText}>Ir a Pagar</Text>
          )}
        </TouchableOpacity>
        <View style={styles.securePayment}>
          <Banknote size={16} color="#64748B" />
          <Text style={styles.secureText}>Pagos seguros procesados por Mercado Pago</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    alignItems: 'center',
    padding: 32,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 24,
  },
  formContainer: {
    padding: 24,
    flex: 1,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 16,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 16,
    paddingHorizontal: 24,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    marginBottom: 24,
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 40,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 16,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  presetButton: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: 'white',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563EB',
  },
  footer: {
    padding: 24,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  payButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  payButtonDisabled: {
    backgroundColor: '#93C5FD',
    shadowOpacity: 0,
  },
  payButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  securePayment: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 8,
  },
  secureText: {
    fontSize: 12,
    color: '#64748B',
  },
});
