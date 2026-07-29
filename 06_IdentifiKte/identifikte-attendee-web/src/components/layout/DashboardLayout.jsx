import React from 'react';
import { cn } from '../../utils/cn';

export const DashboardLayout = ({ sidebar, children, className }) => {
  return (
    <div className="flex h-screen w-full bg-surface-sunken overflow-hidden text-text-primary">
      {/* Sidebar fixed structural container */}
      <aside className="w-[280px] shrink-0 border-r border-border-subtle bg-surface-base h-full flex flex-col z-content">
        {sidebar}
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 h-full overflow-auto">
        <div className={cn(
          "p-6 md:p-8 lg:p-12 w-full max-w-[1440px] mx-auto",
          // The strict grid system: 4 mobile, 8 tablet, 12 desktop
          "grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-6",
          className
        )}>
          {children}
        </div>
      </main>
    </div>
  );
};
