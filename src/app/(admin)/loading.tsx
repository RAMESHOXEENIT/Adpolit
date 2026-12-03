export default function AdminLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-7 p-5 sm:p-8" aria-label="Loading platform administration">
      <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}
