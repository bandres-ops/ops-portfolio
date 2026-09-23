import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '../ui/Button';

export default function UpgradeCard({ title, description, icon: Icon = Lock, compact = false, eyebrow = 'Función premium', primaryLabel = 'Mejorar plan', primaryHref = '/settings/billing', secondaryLabel, secondaryHref }) {
  return <section className={`rounded-2xl border border-border bg-surface p-5 ${compact ? '' : 'md:p-6'}`}>
    <div className="flex flex-wrap items-center gap-4">
      <span className={`flex shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary ${compact ? 'h-10 w-10' : 'h-12 w-12'}`}><Icon size={compact ? 20 : 23} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">{eyebrow}</p><h2 className={`mt-1 font-bold text-text-primary ${compact ? 'text-base' : 'text-lg'}`}>{title}</h2><p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">{description}</p></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2"><Link to={primaryHref}><Button variant="primary" size="compact">{primaryLabel}</Button></Link>{secondaryLabel && secondaryHref && <Link to={secondaryHref}><Button variant="ghost" size="compact">{secondaryLabel}</Button></Link>}</div>
    </div>
  </section>;
}
