import React from 'react';

export const SkeletonBox = ({ style }) => (
  <div className="skeleton-box" style={{ borderRadius: '12px', ...style }}></div>
);

export const SkeletonCard = () => (
  <div className="glass-card" style={{ padding: 0, overflow: 'hidden', display: 'block', marginBottom: '16px' }}>
    <SkeletonBox style={{ height: '160px', width: '100%', borderRadius: '0' }} />
    <div style={{ padding: '20px' }}>
      <SkeletonBox style={{ height: '16px', width: '80px', marginBottom: '12px' }} />
      <SkeletonBox style={{ height: '28px', width: '200px', marginBottom: '8px' }} />
      <SkeletonBox style={{ height: '14px', width: '150px' }} />
    </div>
  </div>
);

export const SkeletonProfile = () => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
    <div>
      <SkeletonBox style={{ height: '20px', width: '60px', marginBottom: '8px' }} />
      <SkeletonBox style={{ height: '32px', width: '140px' }} />
    </div>
    <SkeletonBox style={{ height: '48px', width: '48px', borderRadius: '50%' }} />
  </div>
);
