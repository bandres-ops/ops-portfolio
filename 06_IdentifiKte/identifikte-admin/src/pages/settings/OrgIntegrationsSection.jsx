import React, { useEffect, useState } from 'react';
import { Cable, CreditCard, KeyRound, Webhook } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import OrgWebhooksSection from './OrgWebhooksSection';
import OrgApiKeysSection from './OrgApiKeysSection';
import OrgConnectorsSection from './OrgConnectorsSection';
import OrgMercadoPagoSection from './OrgMercadoPagoSection';

const TABS = [
  { id: 'payments', label: 'Pagos', icon: CreditCard },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook },
  { id: 'api-keys', label: 'API Keys', icon: KeyRound },
  { id: 'connectors', label: 'Conectores', icon: Cable },
];

export default function OrgIntegrationsSection() {
  const location = useLocation();
  const navigate = useNavigate();
  const requestedTab = new URLSearchParams(location.search).get('tab');
  const [activeTab, setActiveTab] = useState(TABS.some((tab) => tab.id === requestedTab) ? requestedTab : 'payments');

  useEffect(() => {
    if (TABS.some((tab) => tab.id === requestedTab)) setActiveTab(requestedTab);
  }, [requestedTab]);

  const selectTab = (tab) => {
    setActiveTab(tab);
    navigate(`/settings/integrations?tab=${tab}`, { replace: true });
  };
  const content = activeTab === 'payments' ? <OrgMercadoPagoSection /> : activeTab === 'webhooks' ? <OrgWebhooksSection /> : activeTab === 'api-keys' ? <OrgApiKeysSection /> : <OrgConnectorsSection />;

  return <div className="space-y-6">
    <div className="border-b border-border-subtle">
      <nav aria-label="Tipos de integración" className="flex gap-5 overflow-x-auto">
        {TABS.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => selectTab(id)} aria-current={activeTab === id ? 'page' : undefined} className={`flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 pt-2 text-sm font-semibold transition-colors ${activeTab === id ? 'border-brand-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><Icon size={16} />{label}</button>)}
      </nav>
    </div>
    <div key={activeTab} className="min-w-0">{content}</div>
  </div>;
}
