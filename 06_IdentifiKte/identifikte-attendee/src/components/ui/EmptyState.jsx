import React from 'react';

export const EmptyState = ({ icon: Icon, title, message }) => (
  <div className="glass-card" style={{ padding: '40px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
      <Icon size={40} color="var(--text-soft)" />
    </div>
    <h3 style={{ fontSize: '20px', marginBottom: '8px', color: 'var(--text)' }}>{title}</h3>
    <p style={{ color: 'var(--text-soft)', fontSize: '15px', lineHeight: '1.5' }}>{message}</p>
  </div>
);
