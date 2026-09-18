import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const REFRESH_TOKEN_KEY = 'identifikte.mobile.refresh-token';

export const isNativeMobileApp = () => Capacitor.isNativePlatform();

export const getNativeRefreshToken = async () => {
  if (!isNativeMobileApp()) return null;
  const { value } = await Preferences.get({ key: REFRESH_TOKEN_KEY });
  return value || null;
};

export const setNativeRefreshToken = async (token) => {
  if (!isNativeMobileApp() || !token) return;
  await Preferences.set({ key: REFRESH_TOKEN_KEY, value: token });
};

export const clearNativeRefreshToken = async () => {
  if (!isNativeMobileApp()) return;
  await Preferences.remove({ key: REFRESH_TOKEN_KEY });
};
