import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button } from '../ui/Button';

export default function UpgradeCard({ title, description, icon: Icon = Lock, compact = false }) {
  return <section className={`rounded-xl border border-border bg-surface text-center ${compact ? 'p-4' : 'p-8 shadow-xl'}`}>
    <div className={`mx-auto mb-4 flex items-center justify-center rounded-full bg-brand-primary/10 ${compact ? 'h-10 w-10' : 'h-14 w-14'}`}><Icon className="text-brand-primary" size={compact ? 20 : 28} aria-hidden="true" /></div>
    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">Función premium</p>
    <h2 className={`${compact ? 'text-base' : 'text-xl'} font-bold text-text-primary`}>{title}</h2>
    <p className="mx-auto mt-2 max-w-md text-sm leading-5 text-text-secondary">{description}</p>
    <Link to="/settings/billing" className="mt-5 block"><Button variant="primary" className="w-full">Mejorar plan</Button></Link>
  </section>;
}
