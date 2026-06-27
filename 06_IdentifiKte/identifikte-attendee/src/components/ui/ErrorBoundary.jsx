import React from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';
import { MobileShell } from '../layout/MobileShell';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <MobileShell>
          <div style={{ padding: '40px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
            <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
              <AlertTriangle size={40} color="var(--danger)" />
            </div>
            <h3 style={{ fontSize: '24px', marginBottom: '16px', color: 'var(--text)' }}>¡Ups! Algo salió mal</h3>
            <p style={{ color: 'var(--text-soft)', fontSize: '15px', lineHeight: '1.5', marginBottom: '32px' }}>
              Ha ocurrido un error inesperado al procesar tu solicitud.
            </p>
            <button 
              onClick={() => window.location.reload()}
              style={{ background: 'var(--primary)', color: 'white', padding: '16px 32px', borderRadius: '24px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: '600' }}
            >
              <RefreshCcw size={20} />
              Reintentar
            </button>
          </div>
        </MobileShell>
      );
    }

    return this.props.children;
  }
}
