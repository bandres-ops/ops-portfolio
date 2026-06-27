export const Sidebar = ({ children, className = '' }) => (
  <aside className={`hidden md:flex flex-col w-64 h-screen bg-surface-base border-r border-border-default sticky top-0 transition-colors duration-fast ${className}`}>
    <div className="p-6">
      <h1 className="text-xl font-bold text-text-primary tracking-tight">IdentifiKte</h1>
    </div>
    <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
      {children}
    </nav>
  </aside>
);
