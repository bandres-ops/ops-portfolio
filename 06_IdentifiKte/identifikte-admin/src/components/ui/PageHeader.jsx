/**
 * PageHeader — Consistent header for all pages.
 *
 * @param {string} badge - Optional badge text above the title
 * @param {string} title - Main title
 * @param {string} subtitle - Subtitle with lower contrast
 * @param {ReactNode} actions - Action buttons aligned right
 * @param {string} className - Extra classes
 */
export const PageHeader = ({ badge, title, subtitle, actions, className = '', actionsClassName = '' }) => (
  <header className={`mb-6 flex min-w-0 flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:mb-8 sm:gap-5 sm:pb-6 md:flex-row md:items-start ${className}`}>
    <div className="min-w-0 flex-1">
      {badge && (
        <span className="eyebrow mb-2 flex items-center gap-2 text-brand-text before:h-px before:w-5 before:bg-brand-primary before:content-['']">
          {badge}
        </span>
      )}
      <h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">{title}</h1>
      {subtitle && (
        <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">{subtitle}</p>
      )}
    </div>
    {actions && (
      <div className={`flex shrink-0 flex-wrap items-center gap-2 md:justify-end ${actionsClassName}`}>
        {actions}
      </div>
    )}
  </header>
);

PageHeader.displayName = 'PageHeader';
