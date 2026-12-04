import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';

// Full-screen result overlay so the staff operator reads the outcome at a
// glance (green/red), from across the entrance, without hunting for a card
// below the camera. Success auto-dismisses (see useScannerFeedback); warnings
// and errors wait for an explicit tap.

const PALETTE = {
  success: { border: '#22B982', fg: '#22B982', bgTint: 'rgba(34,185,130,0.16)', Icon: CheckCircle2 },
  warning: { border: '#F0A51B', fg: '#F0A51B', bgTint: 'rgba(240,165,27,0.16)', Icon: ShieldAlert },
  danger: { border: '#EF5B5B', fg: '#EF5B5B', bgTint: 'rgba(239,91,91,0.16)', Icon: XCircle },
};

export default function ScannerResultOverlay({ overlayState, onDismiss }) {
  if (!overlayState) return null;
  const theme = PALETTE[overlayState.type] || PALETTE.warning;
  const { Icon } = theme;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={overlayState.title}
      onClick={overlayState.type === 'success' ? onDismiss : undefined}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'rgba(8,10,11,0.86)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '420px',
          borderRadius: '28px',
          padding: '32px 24px calc(28px + env(safe-area-inset-bottom))',
          background: '#1A1E1F',
          border: `2px solid ${theme.border}`,
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '72px',
            height: '72px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '18px',
            background: theme.bgTint,
            color: theme.fg,
          }}
        >
          <Icon size={44} />
        </div>

        <h2 style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.01em', margin: '0 0 8px', color: theme.fg }}>
          {overlayState.title}
        </h2>

        {overlayState.message && (
          <p style={{ fontSize: '1.05rem', lineHeight: 1.4, margin: 0, color: '#F5F7F6', opacity: 0.9, overflowWrap: 'anywhere' }}>
            {overlayState.message}
          </p>
        )}

        {overlayState.participantName && (
          <div
            style={{
              width: '100%',
              marginTop: '18px',
              padding: '16px',
              borderRadius: '18px',
              background: '#121416',
              border: '1px solid #30383A',
            }}
          >
            <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#A7AFAC', marginBottom: '4px' }}>
              Asistente
            </span>
            <span style={{ display: 'block', fontSize: '1.2rem', fontWeight: 700, color: '#F5F7F6', overflowWrap: 'anywhere' }}>
              {overlayState.participantName}
            </span>
            {overlayState.meta && (
              <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginTop: '4px', color: theme.fg }}>
                {overlayState.meta}
              </span>
            )}
          </div>
        )}

        {overlayState.type === 'success' ? (
          <span style={{ marginTop: '18px', fontSize: '0.85rem', color: '#747D79' }}>
            Tocá para continuar
          </span>
        ) : (
          <button
            type="button"
            className="primary-btn"
            onClick={onDismiss}
            style={{ width: '100%', marginTop: '22px', minHeight: '56px', fontSize: '1.1rem', fontWeight: 700 }}
          >
            Escanear de nuevo
          </button>
        )}
      </div>
    </div>
  );
}
