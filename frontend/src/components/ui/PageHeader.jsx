export default function PageHeader({ title, description, actions, children }) {
  return (
    <div className="mb-7 flex animate-fade-up flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {children}
        <h1 className="flex items-center gap-3 font-display text-3xl font-extrabold tracking-tight">
          <span className="h-8 w-1.5 shrink-0 rounded-full bg-aurora" aria-hidden />
          <span className="bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-800 bg-clip-text text-transparent">{title}</span>
        </h1>
        {description && <p className="mt-1.5 pl-[18px] text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
