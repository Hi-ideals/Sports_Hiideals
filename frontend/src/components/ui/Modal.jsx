import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Dialog rendered into <body> through a portal, so it always covers the whole page.
 * (Rendered in place, a parent with a transform – e.g. an animated card or a scrolling
 * table – becomes its containing block and clips it.)
 * The body scrolls inside the dialog when the form is taller than the screen.
 */
export default function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[size];

  return createPortal(
    <div className="fixed inset-0 z-[100] flex animate-fade-in items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative flex max-h-[calc(100dvh-1.5rem)] w-full ${width} animate-fade-up flex-col overflow-hidden rounded-2xl bg-white shadow-[0_30px_80px_-20px_rgb(30_27_75/0.45)] ring-1 ring-slate-900/5 sm:max-h-[calc(100dvh-2rem)]`}
      >
        <div className="h-1 w-full shrink-0 bg-aurora" />
        <div className="flex shrink-0 items-center justify-between px-5 py-4 sm:px-6">
          <h2 className="font-display text-lg font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:rotate-90 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
