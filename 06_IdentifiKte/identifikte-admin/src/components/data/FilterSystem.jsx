import { useState, useEffect, memo } from 'react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

/**
 * FilterSystem isolates complex form states from parent components,
 * preventing full-page re-renders during high-speed typing.
 */
export const FilterSystem = memo(({ 
  onFilter, 
  debounceMs = 300,
  placeholder = 'Buscar...',
  className = ''
}) => {
  const [localQuery, setLocalQuery] = useState('');

  // Auto-apply debounced search
  useEffect(() => {
    if (!onFilter) return;
    
    const handler = setTimeout(() => {
      onFilter(localQuery);
    }, debounceMs);

    return () => clearTimeout(handler);
  }, [localQuery, debounceMs, onFilter]);

  const handleClear = () => {
    setLocalQuery('');
    if (onFilter) onFilter('');
  };

  return (
    <div className={`flex flex-col md:flex-row items-center gap-4 p-4 bg-surface-elevated border border-border-default rounded-xl ${className}`}>
      <div className="flex-1 w-full relative">
        <Input 
          type="text" 
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder={placeholder}
          leftIcon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          }
        />
        {localQuery && (
          <button 
            className="absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary transition-colors focus:outline-none"
            onClick={handleClear}
            aria-label="Limpiar filtro"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
      
      {/* Optional advanced filter controls can go here */}
      <div className="flex items-center gap-2 w-full md:w-auto">
        <Button variant="secondary" className="w-full md:w-auto">Filtros</Button>
      </div>
    </div>
  );
});

FilterSystem.displayName = 'FilterSystem';
