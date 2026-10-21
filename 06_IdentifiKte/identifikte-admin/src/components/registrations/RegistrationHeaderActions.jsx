import { ChevronDown, Download, Ellipsis, Upload, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';

function SecondaryActions({ canUpdateRegistrations, canReadRegistrations, onImportClick, handleExportParticipants, isUploading, exportingKey }) {
  if (!canUpdateRegistrations && !canReadRegistrations) return null;
  return <>
    {canUpdateRegistrations && <>
      <Button variant="outline" className="h-11 w-full px-4 xl:w-auto" leftIcon={<Upload size={18} aria-hidden="true" />} onClick={onImportClick} isLoading={isUploading} disabled={isUploading || Boolean(exportingKey)}>
        Importar
      </Button>
    </>}
    {canReadRegistrations && <Button variant="outline" className="h-11 w-full px-4 xl:w-auto" leftIcon={<Download size={18} aria-hidden="true" />} onClick={handleExportParticipants} isLoading={Boolean(exportingKey)} disabled={isUploading || Boolean(exportingKey)}>
      {exportingKey ? 'Exportando…' : 'Exportar participantes'}
    </Button>}
  </>;
}

export function RegistrationHeaderActions({ canCreateManualRegistration, canUpdateRegistrations, canReadRegistrations, fileInputRef, handleImport, handleExportParticipants, isUploading, exportingKey, onRegister }) {
  const actionsRef = useRef(null);
  const summaryRef = useRef(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const secondaryProps = { canUpdateRegistrations, canReadRegistrations, onImportClick: () => fileInputRef.current?.click(), handleExportParticipants, isUploading, exportingKey };
  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (actionsRef.current?.open && !actionsRef.current.contains(event.target)) {
        actionsRef.current.open = false;
        setActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);
  const closeActions = (restoreFocus = false) => {
    if (actionsRef.current) actionsRef.current.open = false;
    setActionsOpen(false);
    if (restoreFocus) window.requestAnimationFrame(() => summaryRef.current?.focus());
  };
  return <div className="flex w-full flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end xl:w-auto xl:flex-nowrap">
    {canUpdateRegistrations && <input type="file" accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" className="hidden" ref={fileInputRef} onChange={handleImport} aria-label="Importar archivo de participantes" />}
    {canCreateManualRegistration && <Button variant="primary" className="h-11 w-full px-4 sm:w-auto xl:px-5" onClick={onRegister}>
      <UserPlus size={18} aria-hidden="true" /> <span>Registrar asistente</span>
    </Button>}
    {(canUpdateRegistrations || canReadRegistrations) && <>
      <details ref={actionsRef} onToggle={(event) => setActionsOpen(event.currentTarget.open)} onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) { event.preventDefault(); closeActions(true); }
      }} onClick={(event) => {
        if (event.target.closest('button')) closeActions(true);
      }} className="group relative self-start sm:self-auto xl:hidden">
        <summary ref={summaryRef} onClick={() => setActionsOpen(!actionsRef.current?.open)} aria-expanded={actionsOpen} aria-controls="registration-secondary-actions" className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-4 text-sm font-medium text-text-primary hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary [&::-webkit-details-marker]:hidden">
          <Ellipsis size={17} aria-hidden="true" /> Más acciones <ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div id="registration-secondary-actions" className="absolute right-0 top-full z-30 mt-2 flex min-w-56 flex-col gap-2 rounded-xl border border-border bg-surface p-2 shadow-xl">
          <SecondaryActions {...secondaryProps} />
        </div>
      </details>
      <div className="hidden items-center gap-2 xl:flex">
        <SecondaryActions {...secondaryProps} />
      </div>
    </>}
  </div>;
}
