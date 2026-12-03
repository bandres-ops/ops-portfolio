import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function PrintHistoryDrawer({ onClose, children }) {
  const panel = useRef(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const background = [...document.body.children].filter((node) => !node.contains(panel.current) && node.tagName !== 'SCRIPT')
      .map((node) => ({ node, inert: node.inert, hidden: node.getAttribute('aria-hidden') }));
    const focusable = () => [...panel.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), summary, [tabindex="0"]')].filter((node) => node.tabIndex !== -1);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0], last = items.at(-1);
      if (!first) { event.preventDefault(); panel.current.focus(); }
      else if (event.shiftKey && (document.activeElement === first || !panel.current.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel.current.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    (focusable()[0] || panel.current).focus();
    background.forEach(({ node }) => { node.inert = true; node.setAttribute('aria-hidden', 'true'); });
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      background.forEach(({ node, inert, hidden }) => { node.inert = inert; if (hidden === null) node.removeAttribute('aria-hidden'); else node.setAttribute('aria-hidden', hidden); });
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  return createPortal(<div className="fixed inset-0 z-[90] flex justify-end">
    <button type="button" tabIndex={-1} aria-label="Cerrar detalle del lote" onClick={() => close.current()} className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"/>
    <section ref={panel} role="dialog" aria-modal="true" aria-label="Detalle del lote" tabIndex={-1} className="relative flex h-dvh w-full max-w-[600px] flex-col overflow-hidden border-l border-border bg-background text-text-primary shadow-2xl">{children}</section>
  </div>, document.body);
}
