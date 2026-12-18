import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';

/**
 * Guía colapsable por módulo/rol (REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0).
 * Consume entradas del diccionario centralizado src/utils/erpGuides.js.
 */
export default function ModuleProcessGuide({ guide }) {
  const [open, setOpen] = useState(false);
  if (!guide) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-xl transition-colors"
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#234c74] dark:text-[#f7931b]" />
          ¿Cómo funciona esta pantalla? — {guide.roleTitle}
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p className="text-slate-800 dark:text-slate-100 font-medium">{guide.purpose}</p>

          {Array.isArray(guide.steps) && guide.steps.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {guide.steps.map((s) => (
                <div
                  key={s.title}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                >
                  <div className="font-bold text-slate-800 dark:text-slate-100">{s.title}</div>
                  <p className="mt-1">{s.instruction}</p>
                  {s.tip && <p className="mt-1 text-[11px] text-[#234c74] dark:text-amber-300">Tip: {s.tip}</p>}
                </div>
              ))}
            </div>
          )}

          {guide.criteria && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 mb-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Permitido / Esperado
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-emerald-900 dark:text-emerald-200">
                  {(guide.criteria.good || []).map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Bloqueos / No Permitido
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-rose-900 dark:text-rose-200">
                  {(guide.criteria.bad || []).map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {guide.sla && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <Clock className="w-3.5 h-3.5 text-[#f7931b]" /> SLA / Regla clave: {guide.sla}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
