import { CalendarDays, ShieldCheck, UsersRound } from 'lucide-react';

export const AuthBrand = ({ compact = false }) => (
  <div className="inline-flex items-center gap-3" aria-label="identifikte">
    <img src="/identifikte-isotipo.svg" alt="" aria-hidden="true" className={compact ? 'h-10 w-10 object-contain' : 'h-14 w-14 object-contain'} />
    <span className={`brand-wordmark ${compact ? 'text-[27px]' : 'text-[34px]'} text-text-primary`}>identifi<span className="brand-k">k</span>te</span>
  </div>
);

const Benefit = ({ icon: Icon, title, children }) => (
  <div className="flex items-center gap-5">
    <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-xl border border-brand-primary/35 bg-background/20 text-brand-primary shadow-[inset_0_0_28px_rgba(18,201,129,0.04)]">
      <Icon size={31} strokeWidth={1.7} aria-hidden="true" />
    </span>
    <div><h3 className="text-lg font-semibold tracking-[-0.02em] text-text-primary">{title}</h3><p className="mt-1 max-w-[300px] text-[15px] leading-6 text-text-secondary">{children}</p></div>
  </div>
);

const MapArtwork = () => (
  <>
    <style>{`
      @keyframes auth-map-node-pulse { 0%,100%{opacity:.55;transform:scale(.82)} 45%{opacity:1;transform:scale(1.08)} 65%{opacity:.82;transform:scale(1)} }
      @keyframes auth-map-node-halo { 0%,100%{opacity:0;transform:scale(.5)} 42%{opacity:.32;transform:scale(1.2)} 72%{opacity:0;transform:scale(2.15)} }
      .auth-map-node,.auth-map-halo{transform-box:fill-box;transform-origin:center}.auth-map-node{animation:auth-map-node-pulse 3.4s ease-in-out infinite}.auth-map-halo{animation:auth-map-node-halo 3.4s ease-out infinite}
      @media (prefers-reduced-motion:reduce){.auth-map-node,.auth-map-halo{animation:none}.auth-map-node{opacity:1}.auth-map-halo{opacity:.18;transform:scale(1.35)}}
    `}</style>
    <div className="absolute inset-0 opacity-80" aria-hidden="true">
      <svg viewBox="0 0 660 960" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#28a986" strokeWidth="2" opacity=".34">
          <path d="M-40 64 164 134 350 94 548 156 710 114M-42 184 128 222 296 194 488 256 700 226M-20 340 164 292 334 354 520 308 690 370M-36 486 118 446 284 510 472 452 702 518M-10 626 174 574 342 646 514 588 684 646M-28 784 130 724 312 796 498 730 694 806" />
          <path d="M56-20 18 176 86 352 38 548 102 718 54 980M198-20 154 162 214 342 172 512 230 700 190 980M372-20 314 144 390 322 338 510 404 690 356 980M548-20 492 172 566 338 512 548 580 732 532 980" />
        </g>
        <g fill="none" stroke="#19dc98" strokeLinecap="round"><path d="M-24 910C112 800 86 674 214 586S384 438 342 314 410 132 542-18" strokeWidth="4" opacity=".34" /><path d="M664 786C544 734 522 612 458 546S402 394 486 320 578 168 548 58" strokeWidth="3" opacity=".38" /><path d="M-20 180C106 216 208 174 286 108S420 34 520 74" strokeWidth="3" opacity=".29" /></g>
        {[[214,586,0],[342,314,.7],[486,320,1.4],[458,546,2.1],[548,58,2.8]].map(([cx,cy,delay]) => <g key={`${cx}-${cy}`}><circle className="auth-map-halo" cx={cx} cy={cy} r="12" fill="#22f0aa" style={{ animationDelay: `${delay}s` }} /><circle className="auth-map-node" cx={cx} cy={cy} r="6.5" fill="#25efa9" style={{ animationDelay: `${delay}s`, filter: 'drop-shadow(0 0 7px rgba(37,239,169,.95))' }} /><circle cx={cx} cy={cy} r="2" fill="#d8fff1" opacity=".95" /></g>)}
      </svg>
    </div>
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_30%,rgba(20,224,153,0.18),transparent_38%),linear-gradient(180deg,rgba(4,43,35,0.02),rgba(3,31,25,0.26))]" aria-hidden="true" />
  </>
);

export default function AuthShell({ title, description, children, cardClassName = '' }) {
  return (
    <main className="min-h-[100dvh] bg-[#0d1112] font-sans text-text-primary selection:bg-brand-primary/30 lg:grid lg:grid-cols-[minmax(620px,48%)_1fr]">
      <aside className="relative hidden min-h-[100dvh] overflow-hidden border-r border-brand-primary/20 bg-[#06392e] px-[clamp(52px,5.4vw,92px)] py-[clamp(54px,7vh,92px)] lg:flex lg:flex-col">
        <MapArtwork />
        <img src="/identifikte-isotipo.svg" alt="Identifikte" className="relative z-10 h-14 w-14 object-contain" />
        <div className="relative z-10 my-auto py-10">
          <h1 className="max-w-[470px] text-[clamp(40px,3.2vw,54px)] font-bold leading-[1.08] tracking-[-0.045em]">Tu operación,<br />en un solo lugar.</h1>
          <p className="mt-7 max-w-[450px] text-[21px] leading-8 text-text-secondary">Gestioná eventos, asistentes y accesos con claridad.</p>
          <div className="mt-10 space-y-7"><Benefit icon={CalendarDays} title="Eventos bajo control">Organizá, configurá y supervisá tus eventos en tiempo real.</Benefit><Benefit icon={UsersRound} title="Asistentes siempre al día">Gestioná registros, acreditaciones y comunicaciones.</Benefit><Benefit icon={ShieldCheck} title="Accesos más seguros">Controlá ingresos con trazabilidad y confianza.</Benefit></div>
        </div>
        <div className="relative z-10 flex items-center gap-4 text-[11px] font-medium tracking-[0.34em] text-text-secondary"><span className="h-px w-9 bg-brand-primary" />EVENTOS QUE CONECTAN</div>
      </aside>

      <section className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_18%_50%,rgba(11,85,66,0.22),transparent_38%),linear-gradient(135deg,#0d1414_0%,#0d1112_62%)] px-5 py-10 sm:px-10 lg:px-12">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-brand-primary/30 to-transparent" aria-hidden="true" />
        <div className={`w-full max-w-[640px] rounded-[22px] border border-border-strong bg-[#101617]/92 px-6 py-9 shadow-[0_28px_90px_rgba(0,0,0,0.34)] sm:px-12 sm:py-12 lg:px-14 ${cardClassName}`}>
          <div className="mb-9 flex justify-center"><AuthBrand /></div>
          <header className="text-center"><h2 className="text-[34px] font-bold tracking-[-0.04em] sm:text-[40px]">{title}</h2>{description && <p className="mt-2 text-base text-text-secondary sm:text-lg">{description}</p>}</header>
          <div className="mt-9">{children}</div>
        </div>
      </section>
    </main>
  );
}
