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
  <div className={`mb-8 flex flex-col justify-between gap-5 border-b border-border-subtle pb-6 md:flex-row md:items-start ${className}`}>
    <div className="min-w-0">
      {badge && (
        <span className="mb-2 inline-flex items-center rounded-md border border-brand-primary/20 bg-brand-primary/10 px-2.5 py-1 text-[11px] font-semibold text-brand-primary">
          {badge}
        </span>
      )}
      <h1 className="text-2xl font-bold tracking-tight text-text-primary md:text-3xl">{title}</h1>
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
