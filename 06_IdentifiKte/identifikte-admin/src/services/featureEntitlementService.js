import api from './api';

export const FEATURE_CODES = Object.freeze({
  TICKET_SALES: 'TICKET_SALES',
  QR: 'QR',
  SCANNER: 'SCANNER',
  ESSENTIAL_ANALYTICS: 'ESSENTIAL_ANALYTICS',
  BASIC_FORMS: 'BASIC_FORMS',
  FORMS: 'FORMS',
  FREE_EVENTS: 'FREE_EVENTS',
  CASHLESS: 'CASHLESS',
  FILE_UPLOADS: 'FILE_UPLOADS',
  ADVANCED_FORMS: 'ADVANCED_FORMS',
  LIVE_MAP: 'LIVE_MAP',
  GPS_TRACKING: 'GPS_TRACKING',
  ADVANCED_ANALYTICS: 'ADVANCED_ANALYTICS',
  OPERATIONAL_ANALYTICS: 'OPERATIONAL_ANALYTICS',
  ADVANCED_EXPORTS: 'ADVANCED_EXPORTS',
  ADVANCED_BRANDING: 'ADVANCED_BRANDING',
  CUSTOM_INTEGRATIONS: 'CUSTOM_INTEGRATIONS',
  AUTOMATIONS: 'AUTOMATIONS',
  ADVANCED_AUTOMATIONS: 'ADVANCED_AUTOMATIONS',
  WHITE_LABEL: 'WHITE_LABEL',
  OPERATION_GROUPS: 'OPERATION_GROUPS',
  CHECKPOINTS: 'CHECKPOINTS',
  LIVE_OPERATIONS: 'LIVE_OPERATIONS',
  VEHICLE_TRACKING: 'VEHICLE_TRACKING',
  OUTBOUND_WEBHOOKS: 'OUTBOUND_WEBHOOKS',
  CUSTOM_EMAIL_SENDER: 'CUSTOM_EMAIL_SENDER',
  TICKET_TRANSFERS: 'TICKET_TRANSFERS',
});

export const FEATURE_LABELS = Object.freeze({
  TICKET_SALES: 'Venta de entradas',
  QR: 'Códigos QR',
  SCANNER: 'Scanner',
  ESSENTIAL_ANALYTICS: 'Métricas esenciales',
  BASIC_FORMS: 'Formularios básicos',
  FORMS: 'Formularios',
  FREE_EVENTS: 'Eventos gratuitos',
  CASHLESS: 'Operación cashless',
  LIVE_MAP: 'Mapa en vivo',
  GPS_TRACKING: 'Seguimiento GPS',
  CHECKPOINTS: 'Checkpoints',
  ADVANCED_ANALYTICS: 'Analytics avanzados',
  OPERATIONAL_ANALYTICS: 'Analítica operacional',
  ADVANCED_EXPORTS: 'Exportaciones avanzadas',
  FILE_UPLOADS: 'Archivos en formularios',
  ADVANCED_FORMS: 'Formularios avanzados',
  ADVANCED_BRANDING: 'Branding avanzado',
  WHITE_LABEL: 'White label',
  CUSTOM_INTEGRATIONS: 'Integraciones personalizadas',
  OUTBOUND_WEBHOOKS: 'Webhooks salientes',
  CUSTOM_EMAIL_SENDER: 'Remitente de email personalizado',
  AUTOMATIONS: 'Automatizaciones',
  ADVANCED_AUTOMATIONS: 'Automatizaciones avanzadas',
  OPERATION_GROUPS: 'OperaciÃ³n avanzada',
  TICKET_TRANSFERS: 'Transferencias de entradas',
});

export const getFeatureLabel = (featureCode) => FEATURE_LABELS[featureCode] || 'Esta función';

const FEATURE_LIMIT_KEYS = {
  TICKET_SALES: ['allows_ticket_sales'],
  QR: ['allows_qr'],
  SCANNER: ['allows_scanner'],
  ESSENTIAL_ANALYTICS: ['allows_basic_reports'],
  BASIC_FORMS: ['allows_basic_forms'],
  FORMS: ['allows_forms'],
  FREE_EVENTS: ['allows_free_events'],
  CASHLESS: ['allows_cashless'],
  FILE_UPLOADS: ['allows_file_uploads'],
  ADVANCED_FORMS: ['allows_advanced_forms'],
  LIVE_MAP: ['allows_live_map'],
  GPS_TRACKING: ['allows_gps_tracking', 'allows_live_map'],
  ADVANCED_ANALYTICS: ['allows_advanced_analytics'],
  OPERATIONAL_ANALYTICS: ['allows_operational_analytics', 'allows_advanced_analytics'],
  ADVANCED_EXPORTS: ['allows_advanced_exports'],
  ADVANCED_BRANDING: ['allows_advanced_branding'],
  CUSTOM_INTEGRATIONS: ['allows_custom_integrations'],
  AUTOMATIONS: ['allows_automations'],
  ADVANCED_AUTOMATIONS: ['allows_advanced_automations'],
  WHITE_LABEL: ['allows_white_label'],
  OPERATION_GROUPS: ['allows_operation_groups'],
  VEHICLE_TRACKING: ['allows_vehicle_tracking'],
  CHECKPOINTS: ['allows_checkpoints'],
  LIVE_OPERATIONS: ['allows_live_operations'],
  OUTBOUND_WEBHOOKS: ['allows_outbound_webhooks'],
  CUSTOM_EMAIL_SENDER: ['allows_custom_email_sender'],
  TICKET_TRANSFERS: ['allows_ticket_transfers'],
};

export const hasFeatureFromLimits = (limits, feature) => {
  const keys = FEATURE_LIMIT_KEYS[feature] || [feature];
  const configuredKey = keys.find((key) => typeof limits?.[key] === 'boolean');
  return configuredKey ? limits[configuredKey] === true : false;
};

export const getEventFeatureEntitlements = async (eventId) => {
  const response = await api.get(`/api/events/${eventId}/feature-entitlements`);
  return response.data.data?.limits || {};
};

export const getOrganizationFeatureEntitlements = async (organizationId = null) => {
  const params = organizationId ? { organizationId } : undefined;
  const response = await api.get('/api/organization/feature-entitlements', { params });
  return response.data.data?.limits || {};
};
