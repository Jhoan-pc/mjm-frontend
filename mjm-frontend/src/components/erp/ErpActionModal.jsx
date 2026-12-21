import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Modal accesible para confirmaciones y formularios cortos en ERP MJM.
 * Reemplaza por completo a `window.prompt` y `window.confirm`.
 */
export default function ErpActionModal({
  open,
  title,
  subtitle,
  onClose,
  onConfirm,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'navy',
  busy = false,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const confirmCls =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : tone === 'orange'
      ? 'bg-[#f7931b] hover:bg-orange-500 text-zinc-950'
      : 'bg-[#234c74] hover:bg-[#1b3c5d] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="premium-card w-full max-w-md p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-space text-base font-bold text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => !busy && onClose?.()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {children && <div className="space-y-3">{children}</div>}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => !busy && onClose?.()}
            disabled={busy}
            className="btn-precision-secondary disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`h-9 px-4 rounded-lg text-xs font-space font-bold uppercase tracking-wider transition-all disabled:opacity-50 ${confirmCls}`}
          >
            {busy ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
