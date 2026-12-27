export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading workspace content">
      <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"
          />
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200/70 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#151930]">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800/60"
          />
        ))}
      </div>
    </div>
  );
}
