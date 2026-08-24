import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const isWeb = Platform.OS === 'web';

// Note: expo-secure-store does not work on web.
// For web fallback, we use localStorage (though the attendee app is mostly mobile,
// the web build might still be useful for development).
const setItemAsync = async (key, value) => {
  if (isWeb) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.error('Local storage is unavailable:', e);
    }
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

const getItemAsync = async (key) => {
  if (isWeb) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.error('Local storage is unavailable:', e);
      return null;
    }
  } else {
    return await SecureStore.getItemAsync(key);
  }
};

const deleteItemAsync = async (key) => {
  if (isWeb) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.error('Local storage is unavailable:', e);
    }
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
