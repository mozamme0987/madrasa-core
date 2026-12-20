const TONES = {
  primary: "bg-primary/10 text-primary",
  emerald: "bg-emerald-500/10 text-emerald-700",
  amber: "bg-amber-500/10 text-amber-700",
  teal: "bg-teal-500/10 text-teal-700",
};

export default function StatCard({ label, value, note, icon: Icon, tone = "primary" }) {
  return (
    <div className="card-soft p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
            TONES[tone] ?? TONES.primary
          }`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.9} />
        </span>
      </div>
      <p className="mt-3 font-display text-xl leading-tight text-foreground sm:text-2xl">{value}</p>
      <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">{note}</p>
    </div>
  );
}