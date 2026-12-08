import Spinner from './Spinner';

const VARIANTS = {
  primary: 'bg-aurora bg-[length:200%_100%] text-white shadow-[0_4px_14px_-4px_rgb(139_61_255/0.6)] hover:bg-[position:100%_0] hover:shadow-[0_6px_20px_-4px_rgb(255_61_139/0.6)] focus-visible:ring-glow-violet/40',
  secondary: 'border border-slate-200 bg-white text-slate-700 shadow-[0_1px_2px_rgb(15_23_42/0.05)] hover:border-glow-violet/40 hover:text-glow-violet hover:shadow-[0_6px_16px_-8px_rgb(139_61_255/0.5)] focus-visible:ring-glow-violet/20',
  danger: 'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-[0_4px_14px_-4px_rgb(225_29_72/0.6)] hover:from-rose-600 hover:to-red-700 focus-visible:ring-red-500/40',
  ghost: 'text-slate-500 hover:bg-violet-50 hover:text-glow-violet focus-visible:ring-glow-violet/20',
};

const SIZES = {
  sm: 'px-2.5 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-xl',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  className = '',
  children,
  disabled,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition duration-200 active:scale-[0.97] focus-visible:ring-4 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading ? <Spinner className="size-4" /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  );
}
