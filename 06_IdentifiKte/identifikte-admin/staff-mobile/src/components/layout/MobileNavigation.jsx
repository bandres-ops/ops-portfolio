import React from 'react';

// Mobile Navigation - Strictly anchored to bottom (Thumb-Zone)
export const MobileNavigation = ({ tabs, activeTab, onTabChange, centerAction }) => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-[100] border-t border-gray-200 bg-white pb-safe shadow-lg">
      <div className="flex items-center justify-around h-[64px] px-2 relative">
        {tabs.map((tab, idx) => {
          // If we have a centerAction, we might leave space for a massive FAB (Floating Action Button) in the center.
          // This ensures "scan" is immediately accessible at all times without hunting for it.
          const isCenter = idx === Math.floor(tabs.length / 2);
          
          if (isCenter && centerAction) {
            return (
              <div key="center-action" className="relative flex-1 flex justify-center">
                <button
                  onClick={centerAction.onClick}
                  className="absolute -top-6 w-14 h-14 bg-black text-white rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform"
                  aria-label={centerAction.label}
                >
                  <centerAction.icon className="w-6 h-6" />
                </button>
              </div>
            );
          }

          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className="flex-1 flex flex-col items-center justify-center h-full gap-1"
            >
              <tab.icon className={`w-6 h-6 ${isActive ? 'text-black' : 'text-gray-400'}`} />
              <span className={`text-[10px] font-medium ${isActive ? 'text-black' : 'text-gray-400'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
