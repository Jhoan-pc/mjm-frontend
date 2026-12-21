import React from 'react';
import ModuleProcessGuide from './ModuleProcessGuide';
import { ERP_MODULE_GUIDES } from '../../utils/erpGuides';

/**
 * Cabecera limpia y sobria estilo Linear/Stripe para vistas ERP MJM.
 * Incluye disparador `?` bajo demanda para ModuleProcessGuide (sin acordeón fijo al pie).
 */
export default function ErpPageHeader({
  icon: Icon,
  title,
  subtitle,
  guideKey,
  guide,
  badge,
  actions,
}) {
  const resolvedGuide = guide || (guideKey ? ERP_MODULE_GUIDES[guideKey] : null);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-1">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700/80">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-space text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
        {resolvedGuide && <ModuleProcessGuide guide={resolvedGuide} compact />}
      </div>
    </div>
  );
}
