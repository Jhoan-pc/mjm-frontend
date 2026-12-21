import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Clock, HelpCircle, X } from 'lucide-react';
import { ERP_MODULE_GUIDES } from '../../utils/erpGuides';

/**
 * Guía operativa por módulo/rol (REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0).
 * Soporta `guide` o `guideKey` / `moduleKey`, y modo `compact` (botón `?` con modal bajo demanda).
 */
export default function ModuleProcessGuide({ guide, guideKey, moduleKey, compact = false }) {
  const [open, setOpen] = useState(false);
  const resolved = guide || ERP_MODULE_GUIDES[guideKey || moduleKey];

  useEffect(() => {
    if (!open || !compact) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, compact]);

  if (!resolved) return null;

  const content = (
    <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
      <p className="text-slate-800 dark:text-slate-100 font-medium">{resolved.purpose}</p>

      {Array.isArray(resolved.steps) && resolved.steps.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {resolved.steps.map((s) => (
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

      {resolved.criteria && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
            <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Permitido / Esperado
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-emerald-900 dark:text-emerald-200">
              {(resolved.criteria.good || []).map((g) => <li key={g}>{g}</li>)}
            </ul>
          </div>
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
            <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Bloqueos / No Permitido
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-rose-900 dark:text-rose-200">
              {(resolved.criteria.bad || []).map((b) => <li key={b}>{b}</li>)}
            </ul>
          </div>
        </div>
      )}

      {resolved.sla && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          <Clock className="w-3.5 h-3.5 text-[#f7931b]" /> SLA / Regla clave: {resolved.sla}
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Guía operativa de esta pantalla"
          aria-label="Guía operativa de esta pantalla"
          className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-[#234c74] dark:hover:text-[#f7931b] flex items-center justify-center transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {open && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="font-space text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                  <BookOpen className="w-4 h-4 text-[#234c74] dark:text-[#f7931b]" />
                  {resolved.roleTitle}
                </span>
                <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {content}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-xl transition-colors"
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#234c74] dark:text-[#f7931b]" />
          ¿Cómo funciona esta pantalla? — {resolved.roleTitle}
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {open && <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800">{content}</div>}
    </div>
  );
}
