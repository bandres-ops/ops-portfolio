export default function FinanceMetricCards({ financeCards }) {
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {financeCards.map(({ label, value, detail, icon: Icon }) => (
        <div
          key={label}
          className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
        >
          <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
            <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm text-text-secondary">{label}</p>
            <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p>
            {detail && <p className="mt-2 text-xs text-text-secondary">{detail}</p>}
          </div>
        </div>
      ))}
    </section>
  );
}
