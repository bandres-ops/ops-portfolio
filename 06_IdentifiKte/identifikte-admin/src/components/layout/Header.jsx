export const Header = ({ title, children, className = '' }) => (
  <header className={`sticky top-0 z-sticky w-full h-16 bg-surface-base/80 backdrop-blur-md border-b border-border-default flex items-center justify-between px-4 md:px-8 transition-colors duration-fast ${className}`}>
    <h2 className="text-lg font-semibold text-text-primary tracking-tight truncate">
      {title}
    </h2>
    <div className="flex items-center gap-4">
      {children}
    </div>
  </header>
);
