import React from 'react';
import { Inbox } from 'lucide-react';

/**
 * Estado vacío amigable para listados/tablas ERP sin registros.
 */
export default function ErpEmptyState({
  icon: Icon = Inbox,
  title = 'Sin registros aún',
  description = 'Cuando agregues información aparecerá organizada aquí.',
  action,
}) {
  return (
    <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-900/30">
      <div className="w-10 h-10 rounded-full bg-[#234c74]/10 dark:bg-[#234c74]/30 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
        <Icon className="w-5 h-5" />
      </div>
      <p className="font-space text-sm font-bold text-slate-800 dark:text-slate-200">{title}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
