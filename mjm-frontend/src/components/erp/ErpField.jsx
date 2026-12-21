import React from 'react';

/**
 * Contenedor de campo de formulario con etiqueta explícita y ayuda opcional.
 * Garantiza contraste en modo claro/oscuro junto con `.input-precision`.
 */
export default function ErpField({ label, required = false, hint, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 text-xs ${className}`}>
      {label && (
        <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
          <span>{label}</span>
          {required && <span className="text-[#f7931b]">*</span>}
        </span>
      )}
      {children}
      {hint && <span className="text-[11px] text-slate-400 dark:text-slate-500">{hint}</span>}
    </label>
  );
}
