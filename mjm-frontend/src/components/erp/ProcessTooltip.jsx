import React, { useState, useRef, useEffect, useCallback } from 'react';
import { HelpCircle, Target, Calculator, AlertCircle, Info } from 'lucide-react';

/**
 * Tooltip operativo auto-posicionado (REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0).
 * Explica fórmulas, metas y candados sin recortarse en los bordes del viewport.
 */
export default function ProcessTooltip({
  title,
  formula,
  description,
  worldClassTarget,
  consequence,
  align = 'center',
}) {
  const [isVisible, setIsVisible] = useState(false);
  const [placement, setPlacement] = useState('bottom');
  const [horizontalAlign, setHorizontalAlign] = useState(align);
  const containerRef = useRef(null);

  const calculatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    if (spaceAbove < 280 && spaceBelow >= spaceAbove) {
      setPlacement('bottom');
    } else if (spaceBelow < 280 && spaceAbove > spaceBelow) {
      setPlacement('top');
    } else {
      setPlacement('bottom');
    }

    const tooltipHalfWidth = 145;
    const screenWidth = window.innerWidth;
    if (rect.left + tooltipHalfWidth > screenWidth - 20) {
      setHorizontalAlign('right');
    } else if (rect.left - tooltipHalfWidth < 20) {
      setHorizontalAlign('left');
    } else {
      setHorizontalAlign(align);
    }
  }, [align]);

  useEffect(() => {
    if (!isVisible) return undefined;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsVisible(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setIsVisible(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    window.addEventListener('resize', calculatePosition);
    window.addEventListener('scroll', calculatePosition, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', calculatePosition);
      window.removeEventListener('scroll', calculatePosition, true);
    };
  }, [isVisible, calculatePosition]);

  const verticalClass = placement === 'bottom' ? 'top-[calc(100%+8px)]' : 'bottom-[calc(100%+8px)]';
  const horizontalClass =
    horizontalAlign === 'left'
      ? 'left-0'
      : horizontalAlign === 'right'
      ? 'right-0'
      : 'left-1/2 -translate-x-1/2';

  return (
    <div ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={() => {
          if (!isVisible) calculatePosition();
          setIsVisible((v) => !v);
        }}
        onMouseEnter={() => {
          calculatePosition();
          setIsVisible(true);
        }}
        onMouseLeave={() => setIsVisible(false)}
        onFocus={() => {
          calculatePosition();
          setIsVisible(true);
        }}
        onBlur={() => setIsVisible(false)}
        className="p-0.5 rounded-full text-slate-400 hover:text-[#234c74] dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors"
        aria-label={`Información sobre ${title}`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {isVisible && (
        <div
          role="tooltip"
          className={`absolute z-[9999] w-[290px] max-w-[calc(100vw-32px)] p-3 rounded-xl bg-slate-900 text-white text-xs shadow-2xl border border-slate-700 leading-relaxed ${verticalClass} ${horizontalClass}`}
        >
          <div className="flex items-center gap-1.5 font-bold text-emerald-400 border-b border-slate-800 pb-1.5 mb-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>{title}</span>
          </div>
          {formula && (
            <div className="my-1.5 p-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300">
              <div className="flex items-center gap-1 text-[10px] uppercase font-sans font-bold text-emerald-400 mb-0.5">
                <Calculator className="w-3 h-3" /> Fórmula
              </div>
              {formula}
            </div>
          )}
          <p className="text-slate-300 my-1">{description}</p>
          {worldClassTarget && (
            <div className="mt-2 px-2 py-1 rounded-lg bg-amber-950/60 border border-amber-700/40 text-amber-200 flex items-center justify-between text-[11px] font-semibold">
              <span className="flex items-center gap-1">
                <Target className="w-3 h-3 text-amber-400" /> Meta:
              </span>
              <span className="font-mono">{worldClassTarget}</span>
            </div>
          )}
          {consequence && (
            <div className="mt-2 pt-1.5 border-t border-slate-800 flex items-start gap-1.5 text-[11px] text-slate-300">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-rose-300">Candado / Acción: </strong>
                {consequence}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
