import React from 'react';
import ProcessTooltip from './ProcessTooltip';
import { ERP_TOOLTIPS } from '../../utils/erpGuides';

const DOT_MAP = {
  navy: 'bg-[#234c74]',
  orange: 'bg-[#f7931b]',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
};

/**
 * Tarjeta KPI sobria estilo Linear/Stripe (borde neutro 1px, sin filetes gruesos de colores).
 */
export default function ErpStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'navy',
  tooltipId,
}) {
  const dotCls = DOT_MAP[tone] || DOT_MAP.navy;
  return (
    <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
          <span className="truncate">{label}</span>
          {tooltipId && ERP_TOOLTIPS[tooltipId] && <ProcessTooltip {...ERP_TOOLTIPS[tooltipId]} />}
        </div>
        <div className="font-data text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
          {value}
        </div>
        {hint && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {hint}
          </div>
        )}
      </div>
      {Icon && (
        <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60">
          <Icon className="w-4 h-4" />
        </div>
      )}
    </div>
  );
}
