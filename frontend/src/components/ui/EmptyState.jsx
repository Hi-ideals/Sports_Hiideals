export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex animate-fade-up flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <div className="relative mb-4">
          <div className="absolute inset-0 scale-150 rounded-full bg-aurora opacity-20 blur-xl" />
          <div className="relative grid size-14 animate-float place-items-center rounded-2xl bg-aurora text-white shadow-[0_10px_30px_-8px_rgb(139_61_255/0.7)]">
            <Icon className="size-6" />
          </div>
        </div>
      )}
      <h3 className="font-display text-base font-bold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
