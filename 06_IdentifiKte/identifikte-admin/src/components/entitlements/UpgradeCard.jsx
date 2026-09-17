import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '../ui/Button';

export default function UpgradeCard({ title, description, icon: Icon = Lock, compact = false, eyebrow = 'Función premium', primaryLabel = 'Mejorar plan', primaryHref = '/settings/billing', secondaryLabel, secondaryHref }) {
  return <section className={`relative isolate overflow-hidden rounded-2xl border border-border bg-surface ${compact ? 'min-h-[240px]' : 'min-h-[320px] shadow-xl'}`}>
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 select-none opacity-25 blur-[6px] ${compact ? 'p-7' : 'p-5 opacity-35 blur-[5px]'}`}>
      <div className="flex items-center justify-between border-b border-border-subtle pb-4"><div className="h-3 w-32 rounded-full bg-text-muted/60" /><div className="h-7 w-20 rounded-lg bg-brand-primary/30" /></div>
      {compact ? (
        <div className="absolute bottom-7 left-7 right-7 flex items-end justify-between"><div className="h-3 w-1/2 rounded-full bg-text-muted/40" /><div className="h-9 w-28 rounded-lg bg-brand-primary/35" /></div>
      ) : (
        <><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="h-20 rounded-xl bg-background/80" /><div className="h-20 rounded-xl bg-background/80" /></div><div className="mt-4 space-y-3"><div className="h-3 w-3/4 rounded-full bg-text-muted/50" /><div className="h-3 w-1/2 rounded-full bg-text-muted/40" /><div className="h-9 w-28 rounded-lg bg-brand-primary/35" /></div></>
      )}
    </div>
    <div className="absolute inset-0 flex min-h-full items-center justify-center bg-background/72 p-7 text-center backdrop-blur-[1px]">
      <div className="max-w-md">
        <div className={`mx-auto mb-4 flex items-center justify-center rounded-full bg-brand-primary/10 ${compact ? 'h-10 w-10' : 'h-14 w-14'}`}><Icon className="text-brand-primary" size={compact ? 20 : 28} aria-hidden="true" /></div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">{eyebrow}</p>
        <h2 className={`${compact ? 'text-base' : 'text-xl'} font-bold text-text-primary`}>{title}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-5 text-text-secondary">{description}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Link to={primaryHref}><Button variant="primary">{primaryLabel}</Button></Link>
          {secondaryLabel && secondaryHref && <Link to={secondaryHref}><Button variant="ghost" size="compact">{secondaryLabel}</Button></Link>}
        </div>
      </div>
    </div>
  </section>;
}
