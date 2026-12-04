import { createContext, useCallback, useContext, useId, useMemo, useRef, useState } from 'react';
import { Dialog } from '../components/ui/Dialog';
import { Button } from '../components/ui/Button';

const ConfirmContext = createContext(null);

const DEFAULTS = {
  title: '¿Confirmás esta acción?',
  description: '',
  confirmLabel: 'Confirmar',
  cancelLabel: 'Cancelar',
  // Button variant for the confirm action: 'primary' | 'destructive' | 'danger' | 'secondary' | 'outline'
  confirmVariant: 'primary',
  // When true the dialog shows a text field and resolves to the string (or null if cancelled).
  prompt: false,
  promptLabel: '',
  promptPlaceholder: '',
  promptInitialValue: '',
  promptRequired: false,
  promptMinLength: 0,
  promptMultiline: false,
};

/**
 * Promise-based confirmation / prompt dialog provider.
 *
 * Replaces native window.confirm / window.prompt (which are unstyled, break the
 * design system, are not accessible, and are blocked in some embedded contexts).
 *
 * Usage:
 *   const confirm = useConfirm();
 *   if (!(await confirm({ description: '¿Eliminar?', confirmVariant: 'destructive' }))) return;
 *
 *   const reason = await confirm({ prompt: true, promptRequired: true, promptMinLength: 5 });
 *   if (reason === null) return; // cancelled
 */
export function ConfirmProvider({ children }) {
  const [options, setOptions] = useState(null); // merged options while open, null when closed
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const resolverRef = useRef(null);
  const fieldId = useId();

  const settle = useCallback((result) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setOptions(null);
    setValue('');
    setTouched(false);
    if (resolve) resolve(result);
  }, []);

  const confirm = useCallback((opts = {}) => {
    const merged = { ...DEFAULTS, ...opts };
    // If a previous dialog is somehow still pending, resolve it as cancelled.
    if (resolverRef.current) {
      const stale = resolverRef.current;
      resolverRef.current = null;
      stale(merged.prompt ? null : false);
    }
    setValue(merged.promptInitialValue || '');
    setTouched(false);
    setOptions(merged);
    return new Promise((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const contextValue = useMemo(() => confirm, [confirm]);

  const isPrompt = Boolean(options?.prompt);
  const trimmed = value.trim();
  const validationError = (() => {
    if (!options || !isPrompt) return '';
    if (options.promptRequired && trimmed.length === 0) return 'Este campo es obligatorio.';
    if (options.promptMinLength > 0 && trimmed.length > 0 && trimmed.length < options.promptMinLength) {
      return `Ingresá al menos ${options.promptMinLength} caracteres.`;
    }
    return '';
  })();
  const confirmDisabled = isPrompt
    && ((options.promptRequired && trimmed.length === 0) || (trimmed.length > 0 && Boolean(validationError)));

  const handleCancel = useCallback(() => {
    settle(isPrompt ? null : false);
  }, [settle, isPrompt]);

  const handleConfirm = useCallback(() => {
    if (!options) return;
    if (options.prompt) {
      setTouched(true);
      if (confirmDisabled) return;
      settle(trimmed);
    } else {
      settle(true);
    }
  }, [options, confirmDisabled, settle, trimmed]);

  const showError = touched && Boolean(validationError);

  return (
    <ConfirmContext.Provider value={contextValue}>
      {children}
      <Dialog
        isOpen={Boolean(options)}
        onClose={handleCancel}
        role="alertdialog"
        size="small"
        title={options?.title}
        description={!isPrompt ? options?.description : undefined}
        containerClassName="z-[1000]"
      >
        {options && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleConfirm();
            }}
          >
            {isPrompt && options.description && (
              <p className="mb-4 text-sm leading-6 text-text-secondary">{options.description}</p>
            )}
            {isPrompt && (
              <div className="mb-5">
                {options.promptLabel && (
                  <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-text-primary">
                    {options.promptLabel}
                  </label>
                )}
                {options.promptMultiline ? (
                  <textarea
                    id={fieldId}
                    autoFocus
                    rows={3}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={options.promptPlaceholder}
                    aria-invalid={showError || undefined}
                    aria-describedby={showError ? `${fieldId}-error` : undefined}
                    className="w-full resize-y rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none transition-colors focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/40"
                  />
                ) : (
                  <input
                    id={fieldId}
                    type="text"
                    autoFocus
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={options.promptPlaceholder}
                    aria-invalid={showError || undefined}
                    aria-describedby={showError ? `${fieldId}-error` : undefined}
                    className="w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none transition-colors focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/40"
                  />
                )}
                {showError && (
                  <p id={`${fieldId}-error`} className="mt-1.5 text-xs font-medium text-danger">{validationError}</p>
                )}
              </div>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={handleCancel}>
                {options.cancelLabel}
              </Button>
              <Button type="submit" variant={options.confirmVariant} disabled={confirmDisabled}>
                {options.confirmLabel}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

/**
 * Graceful degradation when no <ConfirmProvider> is mounted above the caller.
 *
 * The whole app is wrapped in <ConfirmProvider> (see App.jsx), so in production
 * this path is never taken and users always get the accessible dialog. It exists
 * so that components can be unit-tested in isolation (and any stray usage keeps
 * working) by falling back to the native confirm/prompt, preserving the original
 * Promise-based contract: Promise<boolean>, or Promise<string|null> when prompt.
 */
const fallbackConfirm = (opts = {}) => {
  const merged = { ...DEFAULTS, ...opts };
  if (merged.prompt) {
    const message = merged.promptLabel || merged.description || merged.title;
    const result = window.prompt(message, merged.promptInitialValue || '');
    return Promise.resolve(result === null ? null : result);
  }
  const message = merged.description || merged.title;
  return Promise.resolve(window.confirm(message));
};

export const useConfirm = () => {
  const context = useContext(ConfirmContext);
  return context || fallbackConfirm;
};
