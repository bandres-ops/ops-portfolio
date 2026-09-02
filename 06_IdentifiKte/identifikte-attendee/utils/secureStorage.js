import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const isWeb = Platform.OS === 'web';

// Refresh tokens must never be persisted in browser storage. The web client
// relies on the HttpOnly refresh cookie; native clients use SecureStore.
const setItemAsync = async (key, value) => {
  if (isWeb) {
    return;
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

const getItemAsync = async (key) => {
  if (isWeb) {
    return null;
  } else {
    return await SecureStore.getItemAsync(key);
  }
};

const deleteItemAsync = async (key) => {
  if (isWeb) {
    return;
  } else {
    await SecureStore.deleteItemAsync(key);
  }
};

export const saveTokens = async (accessToken, refreshToken) => {
  if (refreshToken) await setItemAsync('refreshToken', refreshToken);
};

export const getRefreshToken = async () => {
  return await getItemAsync('refreshToken');
};

export const clearTokens = async () => {
  await deleteItemAsync('refreshToken');
};

export const clearLegacyTokens = async () => {
  try {
    const keys = ['token', 'accessToken', 'refreshToken', 'user'];
    await AsyncStorage.multiRemove(keys);
  } catch (e) {
    console.error('Error clearing legacy tokens from AsyncStorage', e);
  }
};
