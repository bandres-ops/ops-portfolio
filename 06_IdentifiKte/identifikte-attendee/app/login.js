import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lock, Mail, Eye, EyeOff } from 'lucide-react-native';
import { router } from 'expo-router';
import { theme } from '../utils/theme';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  ActivityIndicator, 
  SafeAreaView, 
  KeyboardAvoidingView, 
  Platform 
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react-native';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { login } = useAuth();
  const router = useRouter();

  const handleLogin = async () => {
    setErrorMsg('');
    if (!email || !password) {
      setErrorMsg('Por favor, ingresa tu email y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace('/(tabs)');
    } catch (error) {
      setErrorMsg(error.response?.data?.error?.message || 'Email o contraseña incorrectos.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <View style={styles.glowBackground} />
        <View style={styles.content}>
          <View style={styles.card}>
            
            <View style={styles.header}>
              <View style={styles.logoContainer}>
                <Image source={require('../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
              </View>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <View style={styles.labelContainer}>
                  <Mail size={12} color={theme.colors.brand.primary} />
                  <Text style={styles.label}>CORREO ELECTRÓNICO</Text>
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="tu@correo.com"
                    placeholderTextColor={theme.colors.text.muted}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelContainer}>
                  <Lock size={12} color={theme.colors.brand.primary} />
                  <Text style={styles.label}>CÓDIGO DE ACCESO</Text>
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={[styles.input, styles.inputPassword]}
                    placeholder="••••••••••••"
                    placeholderTextColor={theme.colors.text.muted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity 
                    style={styles.eyeIcon}
                    onPress={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={20} color={theme.colors.text.muted} /> : <Eye size={20} color={theme.colors.text.muted} />}
                  </TouchableOpacity>
                </View>
              </View>

              {errorMsg ? (
                <View style={styles.errorContainer}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.button, isSubmitting && styles.buttonDisabled]}
                onPress={handleLogin}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator color={theme.colors.text.onBrand} />
                ) : (
                  <View style={styles.buttonContent}>
                    <Text style={styles.buttonText}>INICIAR SECUENCIA DE ACCESO</Text>
                    <Text style={styles.buttonArrow}>→</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerLink}>¿OLVIDASTE TU CONTRASEÑA?</Text>
              <Text style={styles.footerVersion}>IDENTIFIKTE INTELLIGENCE SYSTEM • V5.0</Text>
            </View>

          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background.primary,
  },
  glowBackground: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 600,
    height: 600,
    backgroundColor: theme.colors.brand.soft,
    borderRadius: 300,
    transform: [{ translateX: -300 }, { translateY: -300 }],
  },
  content: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: theme.colors.surface.primary,
    borderRadius: 24,
    padding: 32,
    borderWidth: 1,
    borderColor: theme.colors.border.primary,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoImage: {
    width: '100%',
    height: 40,
    marginBottom: 16,
  },
  titleContainer: {
    flexDirection: 'row',
  },
  titleText: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
    textTransform: 'uppercase',
    letterSpacing: -1,
  },
  titleTextCyan: {
    color: '#06b6d4',
  },
  subtitle: {
    fontSize: 10,
    color: '#71717a',
    letterSpacing: 2,
    fontWeight: '600',
    marginTop: 8,
  },
  form: {
    gap: 16,
  },
  inputGroup: {
    gap: 6,
  },
  labelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.colors.brand.primary,
    letterSpacing: 1,
  },
  inputContainer: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: theme.colors.surface.input,
    borderWidth: 1,
    borderColor: theme.colors.border.subtle,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    color: theme.colors.text.primary,
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  inputPassword: {
    paddingRight: 48,
    letterSpacing: 4,
  },
  eyeIcon: {
    position: 'absolute',
    right: 16,
    height: '100%',
    justifyContent: 'center',
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 91, 91, 0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 91, 91, 0.3)',
    marginTop: 8,
  },
  errorText: {
    color: theme.colors.status.danger,
    fontSize: 12,
    textAlign: 'center',
  },
  button: {
    backgroundColor: theme.colors.brand.primary,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    shadowColor: theme.colors.brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  buttonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  buttonArrow: {
    color: '#000000',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    marginTop: 32,
    alignItems: 'center',
    gap: 16,
  },
  footerLink: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#52525b',
    letterSpacing: 1,
  },
  footerVersion: {
    fontSize: 8,
    color: theme.colors.text.secondary,
    letterSpacing: 2,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
});
