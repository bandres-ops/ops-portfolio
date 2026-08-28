import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import OrgWebhooksSection from './OrgWebhooksSection';
import OrgApiKeysSection from './OrgApiKeysSection';
import OrgConnectorsSection from './OrgConnectorsSection';
import OrgMercadoPagoSection from './OrgMercadoPagoSection';

const SECTION_IDS = new Set(['payments', 'webhooks', 'api-keys', 'connectors']);
const SECTION_TARGETS = {
  payments: 'integration-payments',
  webhooks: 'integration-webhooks',
  'api-keys': 'integration-api-keys',
  connectors: 'integration-connectors',
};

function IntegrationSection({ id, label, children }) {
  return <section id={id} className="scroll-mt-6 border-b border-border-subtle/60 pb-10 last:border-b-0 last:pb-0" aria-labelledby={`${id}-heading`}>
    <p id={`${id}-heading`} className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">{label}</p>
    {children}
  </section>;
}

export default function OrgIntegrationsSection() {
  const { search } = useLocation();
  const requestedTab = new URLSearchParams(search).get('tab');

  useEffect(() => {
    if (!SECTION_IDS.has(requestedTab)) return;
    const target = document.getElementById(SECTION_TARGETS[requestedTab]);
    if (!target) return;
    window.requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [requestedTab]);

  return <div className="w-full space-y-10">
    <IntegrationSection id="integration-payments" label="Pagos">
      <OrgMercadoPagoSection />
    </IntegrationSection>
    <IntegrationSection id="integration-webhooks" label="Webhooks">
      <OrgWebhooksSection />
    </IntegrationSection>
    <IntegrationSection id="integration-api-keys" label="API Keys">
      <OrgApiKeysSection />
    </IntegrationSection>
    <IntegrationSection id="integration-connectors" label="Conectores">
      <OrgConnectorsSection />
    </IntegrationSection>
  </div>;
}
