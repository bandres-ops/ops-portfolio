import React from 'react';
import { SEO } from '../../components/ui/SEO';
import PrivacyContent from '../../components/legal/PrivacyContent';
import { Button } from '../../components/ui/Button';
import { useNavigate } from 'react-router-dom';

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#151719] text-[#F4F6F5] py-8 px-4 sm:px-12 lg:px-24">
      <SEO title="Política de Privacidad | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8 bg-surface-overlay border border-border-strong rounded-2xl overflow-hidden shadow-xl">
        <PrivacyContent />
        <div className="p-4 md:p-8 pt-0 flex justify-end">
          <Button variant="primary" onClick={() => navigate(-1)}>Volver</Button>
        </div>
      </div>
    </div>
  );
}
