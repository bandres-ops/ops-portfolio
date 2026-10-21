import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  CreditCard,
  FileText,
  HelpCircle,
  Info,
  Monitor,
  RadioTower,
  ScanLine,
  Share2,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';

const INITIAL_COMPLETED = ['basics', 'form', 'staff'];
const SUPPORT_WHATSAPP_NUMBER = String(import.meta.env.VITE_SUPPORT_WHATSAPP_NUMBER || '').replace(/\D/g, '');
const SUPPORT_WHATSAPP_MESSAGE = 'Hola, necesito ayuda con IDENTIFIKTE.';
const SUPPORT_WHATSAPP_URL = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(SUPPORT_WHATSAPP_MESSAGE)}`;

const buildStages = (eventId) => {
  const eventBase = eventId ? `/event/${eventId}` : null;
  const eventRoute = (path = '') => eventBase ? `${eventBase}${path}` : '/dashboard';
  return [
    {
      id: 'prepare',
      title: 'Prepará tu evento',
      description: 'Dejá todo listo antes de abrir las inscripciones.',
      tasks: [
        { id: 'basics', title: 'Datos básicos', description: 'Fecha, lugar, capacidad y estado.', icon: FileText, action: 'Ver', route: eventRoute('/settings?tab=general') },
        { id: 'form', title: 'Inscripción', description: 'Configurá la compra o el formulario desde Página pública.', icon: UsersRound, action: 'Configurar', route: eventRoute('/public-page?tab=registration') },
        { id: 'payments', title: 'Cobros', description: 'Precio y medios de pago.', icon: CreditCard, action: 'Continuar', route: eventRoute('/settings?tab=billing'), initialStatus: 'progress' },
        { id: 'public', title: 'Página pública', description: 'Información, apariencia y publicación del evento.', icon: Monitor, action: 'Configurar', route: eventRoute('/public-page?section=appearance') },
      ],
    },
    {
      id: 'publish',
      title: 'Publicá y organizá',
      description: 'Abrí tu evento y dejá preparado al equipo.',
      tasks: [
        { id: 'publish-event', title: 'Activar y compartir', description: 'Publicá el evento y compartí el enlace de inscripción.', icon: Share2, action: 'Activar', route: eventRoute('/settings?tab=general') },
        { id: 'registrations', title: 'Gestionar inscripciones', description: 'Revisá pagos, reenvíos y registros.', icon: UsersRound, action: 'Ver', route: eventRoute() },
        { id: 'staff', title: 'Invitar a tu staff', description: 'Sumá personas y asigná roles.', icon: UserPlus, action: 'Ver', route: eventRoute('/staff') },
        { id: 'scanner', title: 'Probar Scanner y check-in', description: 'Validá un QR antes del día del evento.', icon: ScanLine, action: 'Probar', route: eventRoute('/scanner') },
      ],
    },
    {
      id: 'day',
      title: 'El día y después',
      description: 'Operá el evento y revisá los resultados al terminar.',
      tasks: [
        { id: 'operations', title: 'Operar el día del evento', description: 'Usá Scanner para acreditar y seguí la operación en vivo.', icon: RadioTower, action: 'Abrir operación', route: eventRoute('/operations') },
        { id: 'reports', title: 'Revisar el cierre', description: 'Consultá reportes, auditoría y el resumen final.', icon: BarChart3, action: 'Ver reportes', route: eventRoute('/reports') },
      ],
      note: 'Si tu plan incluye Operación en vivo, podés usar mapa, incidentes y logística desde el evento.',
    },
  ];
};

function StatusPill({ status, onToggle, title }) {
  const completed = status === 'completed';
  const inProgress = status === 'progress';
  return <button
    type="button"
    onClick={onToggle}
    title={completed ? `Marcar “${title}” como pendiente` : `Marcar “${title}” como completado`}
    className={`inline-flex min-h-8 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${completed ? 'bg-brand-primary/10 text-brand-primary' : inProgress ? 'bg-warning/15 text-warning' : 'bg-surface-elevated text-text-secondary'}`}
  >
    {completed ? <CheckCircle2 size={16} fill="currentColor" className="text-brand-primary" /> : inProgress ? <span className="flex h-4 w-4 items-center justify-center rounded-full bg-warning text-background">◷</span> : <Circle size={16} className="text-text-muted" />}
    {completed ? 'Completado' : inProgress ? 'En progreso' : 'Pendiente'}
  </button>;
}

export function GuideModal({ isOpen, onClose, eventId }) {
  const navigate = useNavigate();
  const modalRef = useRef(null);
  const closeRef = useRef(onClose);
  const stages = useMemo(() => buildStages(eventId), [eventId]);
  const storageKey = `identifikte_help_progress_${eventId || 'workspace'}`;
  const [activeStage, setActiveStage] = useState(0);
  const [completed, setCompleted] = useState(() => new Set(INITIAL_COMPLETED));
  const [inProgress, setInProgress] = useState(() => new Set(['payments']));

  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const closeGuide = () => closeRef.current?.();

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (Array.isArray(saved?.completed)) setCompleted(new Set(saved.completed));
      if (Array.isArray(saved?.inProgress)) setInProgress(new Set(saved.inProgress));
      if (Number.isInteger(saved?.activeStage)) setActiveStage(Math.min(2, Math.max(0, saved.activeStage)));
    } catch {
      setCompleted(new Set(INITIAL_COMPLETED));
      setInProgress(new Set(['payments']));
    }
  }, [isOpen, storageKey]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return; }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusable = [...modalRef.current.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const saveProgress = (nextCompleted, nextInProgress = inProgress, nextStage = activeStage) => {
    localStorage.setItem(storageKey, JSON.stringify({ completed: [...nextCompleted], inProgress: [...nextInProgress], activeStage: nextStage }));
  };

  const toggleTask = (taskId) => {
    const nextCompleted = new Set(completed);
    const nextInProgress = new Set(inProgress);
    if (nextCompleted.has(taskId)) nextCompleted.delete(taskId);
    else { nextCompleted.add(taskId); nextInProgress.delete(taskId); }
    setCompleted(nextCompleted);
    setInProgress(nextInProgress);
    saveProgress(nextCompleted, nextInProgress);
  };

  const selectStage = (index) => {
    setActiveStage(index);
    saveProgress(completed, inProgress, index);
  };

  const openTask = (task) => {
    if (!completed.has(task.id)) {
      const next = new Set(inProgress);
      next.add(task.id);
      setInProgress(next);
      saveProgress(completed, next);
    }
    closeGuide();
    navigate(task.route);
  };

  const stage = stages[activeStage];
  const totalTasks = stages.reduce((total, item) => total + item.tasks.length, 0);
  const completedCount = [...completed].filter((id) => stages.some((item) => item.tasks.some((task) => task.id === id))).length;
  const progress = Math.round((completedCount / totalTasks) * 100);

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-[2px] sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeGuide(); }}>
    <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="organizer-guide-title" tabIndex={-1} onMouseDown={(event) => event.stopPropagation()} className="relative flex h-[min(820px,calc(100dvh-2rem))] w-full max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-border-strong bg-background shadow-2xl outline-none">
      <header className="grid shrink-0 gap-6 border-b border-border px-6 py-6 md:grid-cols-[minmax(0,1fr)_330px] md:items-center md:px-10 md:py-8">
        <div className="flex items-center gap-5">
          <BookOpen size={60} strokeWidth={1.7} className="shrink-0 text-brand-primary" aria-hidden="true" />
          <div><h2 id="organizer-guide-title" className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">Guía para organizar tu evento</h2><p className="mt-1 text-base text-text-secondary sm:text-xl">Completá estos pasos para tener todo listo.</p></div>
        </div>
        <div className="pr-10">
          <p className="mb-2 text-sm font-medium text-text-primary sm:text-base">{completedCount} de {totalTasks} pasos completados</p>
          <div className="h-3 overflow-hidden rounded-full bg-input-background" role="progressbar" aria-label="Progreso de la guía" aria-valuemin={0} aria-valuemax={totalTasks} aria-valuenow={completedCount}><div className="h-full rounded-full bg-brand-primary transition-[width] duration-300" style={{ width: `${progress}%` }} /></div>
        </div>
      <button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); closeGuide(); }} aria-label="Cerrar guía para organizar tu evento" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary md:right-6 md:top-6"><X size={25} /></button>
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[390px_minmax(0,1fr)]">
        <nav aria-label="Etapas de la guía" className="border-b border-border p-3 md:border-b-0 md:border-r md:p-5">
          <div className="grid gap-2 sm:grid-cols-3 md:block md:space-y-1">
            {stages.map((item, index) => {
              const count = item.tasks.filter((task) => completed.has(task.id)).length;
              const selected = index === activeStage;
              const stageComplete = count === item.tasks.length;
              return <button key={item.id} type="button" onClick={() => selectStage(index)} className={`relative flex min-h-20 w-full items-center gap-4 rounded-xl px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary md:min-h-[108px] md:px-5 ${selected ? 'bg-brand-primary/10 ring-1 ring-inset ring-brand-primary/40' : 'hover:bg-surface-hover'}`} aria-current={selected ? 'step' : undefined}>
                {index < stages.length - 1 && <span aria-hidden="true" className="absolute left-[39px] top-[75px] hidden h-[54px] w-px bg-border-strong md:block" />}
                <span className={`relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-lg font-semibold ${selected ? 'border-brand-primary bg-brand-primary text-text-on-brand' : stageComplete ? 'border-brand-primary bg-brand-primary text-text-on-brand' : 'border-border-strong bg-surface-elevated text-text-primary'}`}>{stageComplete ? <Check size={23} /> : index + 1}</span>
                <span className="min-w-0"><span className="block text-sm font-bold text-text-primary md:text-base">{item.title}</span><span className="mt-1 block text-xs text-text-secondary md:text-sm">{count} de {item.tasks.length} completados</span></span>
              </button>;
            })}
          </div>
        </nav>

        <main className="min-h-0 overflow-y-auto p-5 custom-scrollbar sm:p-7 md:p-9">
          <h3 className="text-3xl font-bold tracking-tight text-text-primary">{stage.title}</h3>
          <p className="mt-1 text-lg text-text-secondary">{stage.description}</p>
          <div className="mt-6 space-y-3">
            {stage.tasks.map((task) => {
              const Icon = task.icon;
              const status = completed.has(task.id) ? 'completed' : inProgress.has(task.id) || task.initialStatus === 'progress' ? 'progress' : 'pending';
              return <article key={task.id} className="grid items-center gap-4 rounded-xl border border-border bg-surface/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-5">
                <div className="flex min-w-0 items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-text-primary"><Icon size={28} strokeWidth={1.8} /></span><div className="min-w-0"><h4 className="text-base font-bold text-text-primary sm:text-lg">{task.title}</h4><p className="mt-0.5 text-sm text-text-secondary sm:text-base">{task.description}</p></div></div>
                <StatusPill status={status} onToggle={() => toggleTask(task.id)} title={task.title} />
                <div className="flex items-center gap-3"><button type="button" onClick={() => openTask(task)} className={`min-h-11 min-w-32 rounded-lg border px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${status === 'completed' ? 'border-border-strong text-text-primary hover:bg-surface-hover' : 'border-brand-primary bg-brand-primary text-text-on-brand hover:brightness-110'}`}>{task.action}</button><ChevronRight size={23} className="text-text-muted" aria-hidden="true" /></div>
              </article>;
            })}
          </div>
          {stage.note && <div className="mt-7 flex items-start gap-3 text-sm text-text-secondary sm:text-base"><Info size={24} className="shrink-0 text-text-primary" /><p>{stage.note}</p></div>}
        </main>
      </div>

      <footer className="flex shrink-0 flex-col gap-4 border-t border-border px-6 py-5 sm:flex-row sm:items-center sm:justify-between md:px-10">
        <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer" onClick={closeGuide} className="inline-flex min-h-11 items-center gap-3 rounded-lg text-left text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><HelpCircle size={26} className="text-text-secondary" aria-hidden="true" /><span>¿Necesitás ayuda? <span className="font-semibold text-brand-primary underline underline-offset-4">Contactar soporte</span></span></a>
        <button type="button" onClick={() => activeStage < stages.length - 1 ? selectStage(activeStage + 1) : onClose()} className="inline-flex min-h-13 items-center justify-center gap-4 rounded-lg bg-brand-primary px-7 text-base font-bold text-text-on-brand hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">{activeStage < stages.length - 1 ? 'Continuar con la guía' : 'Finalizar guía'}{activeStage < stages.length - 1 && <ArrowRight size={20} />}</button>
      </footer>
    </div>
  </div>;
}
