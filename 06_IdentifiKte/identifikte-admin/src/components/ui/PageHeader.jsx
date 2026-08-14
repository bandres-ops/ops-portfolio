import React from 'react';

/**
 * PageHeader — Consistent header for all pages.
 *
 * @param {string} badge - Optional badge text above the title
 * @param {string} title - Main title
 * @param {string} subtitle - Subtitle with lower contrast
 * @param {ReactNode} actions - Action buttons aligned right
 * @param {string} className - Extra classes
 */
export const PageHeader = ({ badge, title, subtitle, actions, className = '' }) => (
  <div className={`flex flex-col md:flex-row md:items-start justify-between gap-4 mb-8 ${className}`}>
    <div className="min-w-0">
      {badge && (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-header-background text-brand-primary mb-2">
          {badge}
        </span>
      )}
      <h1 className="text-2xl font-bold tracking-tight text-text-primary">{title}</h1>
      {subtitle && (
        <p className="text-sm text-text-secondary mt-1 max-w-xl">{subtitle}</p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);

PageHeader.displayName = 'PageHeader';
