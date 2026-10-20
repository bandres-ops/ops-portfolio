export const EmptyState = ({ icon: Icon, title, message, action, compact = false }) => (
  <div className={`flex w-full flex-col items-center justify-center text-center ${compact ? 'px-4 py-7' : 'px-6 py-12 sm:px-8 sm:py-14'}`}>
    {Icon && (
      <div className={`mb-4 flex items-center justify-center rounded-full bg-surface-hover text-text-secondary ${compact ? 'h-10 w-10' : 'h-12 w-12'}`}>
        <Icon size={compact ? 20 : 22} strokeWidth={1.75} />
      </div>
    )}

    <h3 className={`font-bold text-text-primary ${compact ? 'mb-1 text-base' : 'mb-2 text-lg'}`}>
      {title}
    </h3>

    {message && (
      <p className={`max-w-md leading-relaxed text-text-secondary ${compact ? 'mb-4 text-sm' : 'mb-6 text-sm'}`}>
        {message}
      </p>
    )}

    {action && (
      <div>{action}</div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
