const db = require('../config/database');
const { activeDevicesForUser, revokeTokens } = require('./pushDeviceService');
const { logger } = require('../config/logger');

let firebaseAdmin = null;
let initializationAttempted = false;

const getMessaging = () => {
  if (initializationAttempted) return firebaseAdmin?.messaging?.() || null;
  initializationAttempted = true;
  try {
    firebaseAdmin = require('firebase-admin');
    const hasExplicitCredentials = process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY;
    if (!firebaseAdmin.apps.length) {
      if (hasExplicitCredentials) {
        firebaseAdmin.initializeApp({
          credential: firebaseAdmin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
      } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        firebaseAdmin.initializeApp();
      } else {
        firebaseAdmin = null;
        return null;
      }
    }
    return firebaseAdmin.messaging();
  } catch (error) {
    firebaseAdmin = null;
    logger.warn({ code: error.code || 'FCM_INIT_FAILED' }, 'FCM push is unavailable; durable notifications remain active');
    return null;
  }
};

const sendIncidentAssignment = async ({ organizationId, userId, notification }) => {
  const messaging = getMessaging();
  if (!messaging || !userId || !notification) return { status: 'UNAVAILABLE', sent: 0, removed: 0 };
  const devices = await db.withTenantTransaction(organizationId, (client) => activeDevicesForUser({ client, organizationId, userId }));
  if (!devices.length) return { status: 'NO_ACTIVE_DEVICES', sent: 0, removed: 0 };
  const message = {
    tokens: devices.map((device) => device.token),
    notification: { title: notification.title, body: notification.body },
    data: {
      type: String(notification.type || 'INTERNAL'),
      eventId: String(notification.eventId || ''),
      incidentId: String(notification.incidentId || ''),
      notificationId: String(notification.id),
    },
    android: { priority: 'high', notification: { channelId: 'identifikte_incidents', clickAction: 'FLUTTER_NOTIFICATION_CLICK' } },
  };
  try {
    const response = await messaging.sendEachForMulticast(message);
    const invalidTokens = response.responses
      .map((item, index) => ({ item, token: devices[index].token }))
      .filter(({ item }) => ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(item.error?.code))
      .map(({ token }) => token);
    const removed = invalidTokens.length
      ? await db.withTenantTransaction(organizationId, (client) => revokeTokens({ client, organizationId, tokens: invalidTokens }))
      : 0;
    return { status: 'SENT', sent: response.successCount, failed: response.failureCount, removed };
  } catch (error) {
    logger.warn({ organizationId, userId, code: error.code || 'FCM_SEND_FAILED' }, 'FCM push delivery failed; durable notification remains available');
    return { status: 'FAILED', sent: 0, removed: 0 };
  }
};

module.exports = { sendIncidentAssignment };

