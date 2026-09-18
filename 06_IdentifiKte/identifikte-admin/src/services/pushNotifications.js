import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import api from './api';

let currentToken = null;
let initializedForUser = null;
let navigationHandler = null;
let pendingNavigation = null;
let listenerHandles = [];

const isAndroidApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
const pushNotificationsEnabled = import.meta.env.VITE_PUSH_NOTIFICATIONS_ENABLED === 'true';
const pushTarget = (data = {}) => {
  const eventId = String(data.eventId || '').trim();
  const incidentId = String(data.incidentId || '').trim();
  if (!eventId || !incidentId) return null;
  return { eventId, incidentId, path: `/event/${eventId}/operations/incidents?incidentId=${encodeURIComponent(incidentId)}` };
};
const deliverNavigation = (data) => {
  const target = pushTarget(data);
  if (!target) return;
  if (navigationHandler) navigationHandler(target); else pendingNavigation = target;
};

export const setPushNavigationHandler = (handler) => {
  navigationHandler = handler;
  if (handler && pendingNavigation) { const target = pendingNavigation; pendingNavigation = null; handler(target); }
};

export const registerPushNotifications = async (user) => {
  if (!pushNotificationsEnabled || !isAndroidApp() || !user?.id || initializedForUser === user.id) return;
  initializedForUser = user.id;
  const permission = await PushNotifications.checkPermissions();
  const granted = permission.receive === 'granted' ? permission : await PushNotifications.requestPermissions();
  if (granted.receive !== 'granted') return;
  await PushNotifications.createChannel({ id: 'identifikte_incidents', name: 'Incidentes operativos', description: 'Asignaciones e incidentes operativos', importance: 5, visibility: 1 });
  listenerHandles.push(await PushNotifications.addListener('registration', async ({ value }) => {
    currentToken = value;
    await api.post('/api/push/devices', { token: value, platform: 'ANDROID', appVersion: import.meta.env.VITE_APP_VERSION || null });
  }));
  listenerHandles.push(await PushNotifications.addListener('registrationError', () => {}));
  listenerHandles.push(await PushNotifications.addListener('pushNotificationReceived', (notification) => {
    window.dispatchEvent(new CustomEvent('identifikte:push-received', { detail: notification }));
  }));
  listenerHandles.push(await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => deliverNavigation(notification?.data)));
  await PushNotifications.register();
};

export const revokePushDevice = async () => {
  if (currentToken) {
    try { await api.post('/api/push/devices/revoke', { token: currentToken }); } catch { /* local logout must still complete */ }
  }
  currentToken = null;
  initializedForUser = null;
  await Promise.all(listenerHandles.map((handle) => handle.remove?.()));
  listenerHandles = [];
};

export const clearPushUser = () => { initializedForUser = null; navigationHandler = null; };
