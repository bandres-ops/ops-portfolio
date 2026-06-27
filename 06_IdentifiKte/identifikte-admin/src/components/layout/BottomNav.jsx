export const BottomNav = ({ children, className = '' }) => (
  <nav className={`md:hidden fixed bottom-0 left-0 w-full z-sticky bg-surface-base/90 backdrop-blur-md border-t border-border-default flex items-center justify-around h-16 px-2 pb-safe transition-colors duration-fast ${className}`}>
    {children}
  </nav>
);
