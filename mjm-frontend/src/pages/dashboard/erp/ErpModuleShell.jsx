import React from 'react';
import { ShieldCheck } from 'lucide-react';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_MODULE_TOOLTIPS, ERP_TOOLTIPS } from '../../../utils/erpGuides';

/**
 * Contenedor de aterrizaje para módulos ERP /dashboard/erp/* durante Hito 1.
 * Presenta la guía del proceso y tooltips operativos antes de habilitar las pantallas en Hitos 2-5.
 */
export default function ErpModuleShell({ moduleKey, title, hito }) {
  const guide = ERP_MODULE_GUIDES[moduleKey] || ERP_MODULE_GUIDES.gerencia;
  const tooltipKey = ERP_MODULE_TOOLTIPS[moduleKey] || 'patronPropioVigente';
  const tooltip = ERP_TOOLTIPS[tooltipKey] || ERP_TOOLTIPS.patronPropioVigente;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">{title}</h1>
              <ProcessTooltip {...tooltip} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ruta y RBAC activos (Hito 1). Implementación transaccional programada en {hito}.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#f7931b]/15 text-[#f7931b] border border-[#f7931b]/30">
          {hito}
        </span>
      </div>

      <ModuleProcessGuide guide={guide} />
    </div>
  );
}
