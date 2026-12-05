import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export default function SidebarNavigationGroup({ item, isCollapsed }) {
  const [position, setPosition] = useState(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const id = useId();
  const location = useLocation();
  const Icon = item.icon;
  const childMatch = (to) => {
    const [path, search] = to.split('?');
    if (location.pathname !== path && !location.pathname.startsWith(`${path}/`)) return false;
    if (!search) return true;
    const target = new URLSearchParams(search);
    const current = new URLSearchParams(location.search);
    for (const [key, value] of target) { if (current.get(key) !== value) return false; }
    return true;
  };
  const active = item.children.some(({ to }) => childMatch(to));

  useEffect(() => {
    if (!position) return undefined;
    const contains = (target) => trigger.current?.contains(target) || panel.current?.contains(target);
    const dismiss = (event) => { if (!contains(event.target)) setPosition(null); };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPosition(null);
      trigger.current?.focus();
    };
    const reposition = () => setPosition(null);
    (panel.current?.querySelector('a[aria-current="page"]') || panel.current?.querySelector('a'))?.focus();
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [position]);

  const toggle = () => {
    if (position) return setPosition(null);
    const bounds = trigger.current.getBoundingClientRect();
    const width = Math.min(304, window.innerWidth - 24);
    setPosition({ width, left: Math.max(12, Math.min(bounds.right + 12, window.innerWidth - width - 12)),
      top: Math.max(12, Math.min(bounds.top, window.innerHeight - 292)) });
  };

  return <>
    <button ref={trigger} type="button" onClick={toggle} aria-expanded={Boolean(position)} aria-controls={id}
      aria-label={item.label} title={isCollapsed ? item.label : undefined}
      className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl border text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${isCollapsed ? 'justify-center p-2.5' : 'px-3 py-2.5'} ${active || position ? 'border-brand-primary/20 bg-brand-primary/10 text-brand-primary' : 'border-transparent text-text-muted hover:bg-white/[0.04] hover:text-text-primary'}`}>
      <Icon size={19} aria-hidden="true" />
      {!isCollapsed && <><span className="flex-1 text-left">{item.label}</span><ChevronRight size={15} className={position ? 'rotate-90 transition-transform' : 'transition-transform'} aria-hidden="true" /></>}
    </button>
    {position && createPortal(<nav ref={panel} id={id} aria-label={`Opciones de ${item.label}`} style={position}
      className="fixed z-[100] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl border border-white/10 bg-[#10191a] p-2 text-text-primary shadow-[0_16px_60px_rgba(0,0,0,0.5)]">
      <p className="px-3 pb-2 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">{item.label}</p>
      {item.children.map(({ to, label, icon: ChildIcon }) => { const childActive = childMatch(to); return <NavLink key={to} to={to} onClick={() => setPosition(null)} aria-current={childActive ? 'page' : undefined}
        className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${childActive ? 'bg-brand-primary/10 font-semibold text-brand-primary' : 'text-text-secondary hover:bg-white/5 hover:text-text-primary'}`}>
        <ChildIcon size={18} aria-hidden="true" /><span className="flex-1">{label}</span><ChevronRight size={14} aria-hidden="true" />
      </NavLink>; })}
    </nav>, document.body)}
  </>;
}
