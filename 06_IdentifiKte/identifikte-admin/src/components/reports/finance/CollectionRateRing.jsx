export default function CollectionRateRing({ rate }) {
  const safeRate = Math.max(0, Math.min(Number(rate || 0), 100));
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const completed = (safeRate / 100) * circumference;
  return (
    <svg viewBox="0 0 48 48" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        className="text-input-background"
      />
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={String(completed) + ' ' + String(circumference - completed)}
        className="text-brand-primary"
      />
    </svg>
  );
}
