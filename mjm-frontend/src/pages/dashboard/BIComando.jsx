import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Upload,
  FileSpreadsheet,
  Printer,
  Trash2,
  RefreshCw,
  CheckCircle2,
  X,
  Building2,
  ShieldAlert
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { usePanolStore } from '../../store/panolStore';
import {
  formatCOP,
  compute5YearBudget,
  evaluateInstrumentRCR,
  buildPlantOfflinePackage,
  consolidateOfflinePackages,
  exportBudgetToCSV
} from '../../utils/biComandoCore';
import { isLoanOverdue } from '../../utils/panolRules';
import { purgeSimulatedData } from '../../utils/purgeSimulated';

const MONTH_NAMES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const downloadTextFile = (filename, content, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default function BIComando() {
  const { tenant, user, isSuperAdmin } = useAuthStore();
  const { instruments, activities, loadInstruments } = useInventoryStore();
  const { herramientas, prestamos, funcionarios, subscribePanol } = usePanolStore();

  const tenantId = tenant?.id;
  const canPurge = Boolean(isSuperAdmin || user?.rol === 'cliente_admin');
  const plantas = useMemo(
    () =>
      tenant?.plantas?.length > 0
        ? tenant.plantas
        : [
            { id: 'planta-1', nombre: 'Planta 1 (Base Principal)' },
            { id: 'planta-2', nombre: 'Planta 2 (Simulada)' },
            { id: 'planta-3', nombre: 'Planta 3 (Simulada)' },
            { id: 'planta-4', nombre: 'Planta 4 (Simulada)' }
          ],
    [tenant?.plantas]
  );

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentYear = new Date().getFullYear();

  const [plantaFilter, setPlantaFilter] = useState('all');
  const [ipcPct, setIpcPct] = useState(5);
  const [selectedYearIdx, setSelectedYearIdx] = useState(0);

  // Offline consolidation state (100% in browser memory)
  const [offlinePackages, setOfflinePackages] = useState([]);
  const [offlineWarnings, setOfflineWarnings] = useState([]);
  const [consolidated, setConsolidated] = useState(null);

  // Purge modal state
  const [purgeStep, setPurgeStep] = useState(0); // 0=closed, 1=first confirm, 2=final confirm
  const [purging, setPurging] = useState(false);
  const [toast, setToast] = useState(null);

  const printRef = useRef(null);
  const handlePrintPDF = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Informe_Ejecutivo_BI_${tenant?.id || 'MJM'}_${todayStr}`
  });

  useEffect(() => {
    if (!tenantId) return;
    const unsubInst = loadInstruments(tenantId);
    const unsubPanol = subscribePanol(tenantId);
    return () => {
      if (typeof unsubInst === 'function') unsubInst();
      unsubPanol?.();
    };
  }, [tenantId, loadInstruments, subscribePanol]);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  // Active dataset: consolidated offline packages (in-memory) OR live Firestore data
  const activeData = useMemo(() => {
    if (consolidated) {
      return {
        mode: 'offline',
        instruments: consolidated.instruments,
        activities: consolidated.activities,
        herramientas: consolidated.herramientas,
        prestamos: consolidated.prestamos,
        funcionarios: consolidated.funcionarios
      };
    }
    return {
      mode: 'live',
      instruments,
      activities,
      herramientas,
      prestamos,
      funcionarios
    };
  }, [consolidated, instruments, activities, herramientas, prestamos, funcionarios]);

  const budget = useMemo(
    () =>
      compute5YearBudget({
        instruments: activeData.instruments,
        ipcPct,
        baseYear: currentYear,
        plantaFilter
      }),
    [activeData.instruments, ipcPct, currentYear, plantaFilter]
  );

  const chartData = useMemo(
    () =>
      budget.years.map((y) => ({
        year: String(y.year),
        Calibración: y.byType['Calibración'] || 0,
        Mantenimiento: y.byType['Mantenimiento'] || 0,
        Verificación: y.byType['Verificación'] || 0,
        Calificación: y.byType['Calificación'] || 0,
        Total: y.totalCOP
      })),
    [budget]
  );

  const rcrRows = useMemo(() => {
    const filtered =
      plantaFilter === 'all'
        ? activeData.instruments
        : activeData.instruments.filter((i) => (i.planta_id || 'planta-1') === plantaFilter);

    return filtered
      .map((inst) => evaluateInstrumentRCR(inst, todayStr))
      .sort((a, b) => Number(b.suggestedReplacement) - Number(a.suggestedReplacement) || (b.rcrPct || 0) - (a.rcrPct || 0));
  }, [activeData.instruments, plantaFilter, todayStr]);

  const suggestedCount = useMemo(
    () => rcrRows.filter((r) => r.suggestedReplacement).length,
    [rcrRows]
  );

  const openLoans = useMemo(() => {
    const filtered =
      plantaFilter === 'all'
        ? activeData.prestamos
        : activeData.prestamos.filter(
            (p) => p.planta_origen_id === plantaFilter || p.planta_destino_id === plantaFilter
          );
    return filtered.filter((p) => p.estado !== 'devuelto');
  }, [activeData.prestamos, plantaFilter]);

  const overdueLoansCount = useMemo(
    () => openLoans.filter((p) => isLoanOverdue(p, todayStr)).length,
    [openLoans, todayStr]
  );

  const getPlantaNombre = (plantaId) =>
    plantas.find((p) => p.id === plantaId)?.nombre || plantaId || 'N/A';

  const handleExportPlantPackage = (planta) => {
    const pkg = buildPlantOfflinePackage({
      tenantId,
      plantaId: planta.id,
      plantaNombre: planta.nombre,
      instruments,
      activities,
      herramientas,
      prestamos,
      funcionarios
    });
    downloadTextFile(
      `${tenantId || 'mjm'}_${planta.id}_${todayStr}.mjmreport`,
      JSON.stringify(pkg, null, 2),
      'application/json'
    );
    showToast('success', `Paquete offline exportado para ${planta.nombre}.`);
  };

  const handleExportCSV = () => {
    const scopeName = plantaFilter === 'all' ? 'Todas las Plantas' : getPlantaNombre(plantaFilter);
    const csv = exportBudgetToCSV(budget, scopeName);
    downloadTextFile(`presupuesto_5_anios_${plantaFilter}_${todayStr}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('success', 'CSV de presupuesto 5 años exportado para Excel.');
  };

  const handleImportReports = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      const parsedNew = [];
      for (const file of files) {
        const text = await file.text();
        parsedNew.push(JSON.parse(text));
      }
      const combinedInputs = [...offlinePackages, ...parsedNew];
      const result = consolidateOfflinePackages(combinedInputs, tenantId);
      setOfflinePackages(combinedInputs);
      setOfflineWarnings(result.warnings);
      setConsolidated(result);
      showToast('success', `Consolidados en memoria ${result.loadedPlants.length} reportes de planta (sin sobrescribir BD).`);
    } catch (err) {
      showToast('error', err.message || 'Error leyendo archivo .mjmreport.');
    } finally {
      e.target.value = '';
    }
  };

  const handlePurgeSimulated = async () => {
    if (!canPurge || !tenantId) return;
    setPurging(true);
    try {
      const res = await purgeSimulatedData(tenantId);
      setPurgeStep(0);
      showToast('success', `Purga completada: ${res.deletedTotal} registros simulados eliminados. Planta 1 intacta.`);
    } catch (err) {
      showToast('error', err.message || 'Error ejecutando purga de simulados.');
    } finally {
      setPurging(false);
    }
  };

  const selectedYearData = budget.years[selectedYearIdx] || budget.years[0];

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-300">
      {/* Cabecera & Acciones Principales */}
      <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-[#f7931b]">
            <BarChart3 size={14} /> Inteligencia Ejecutiva Multi-Planta
          </div>
          <h1 className="text-xl md:text-2xl font-space font-black text-[var(--text-main)] tracking-tight mt-1">
            BI Ejecutivo de Comando
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Proyección de costos a 5 años (COP + IPC), índice RCR Reparar vs. Reemplazar y consolidación offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-[var(--background)] px-3 h-10 rounded-xl border border-[var(--outline-color)]">
            <Building2 size={14} className="text-[#f7931b]" />
            <select
              value={plantaFilter}
              onChange={(e) => setPlantaFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-[var(--text-main)] outline-none cursor-pointer"
            >
              <option value="all">Todas las Plantas ({plantas.length})</option>
              {plantas.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </div>

          <button
            onClick={handlePrintPDF}
            className="h-10 px-4 rounded-xl bg-[#234c74] hover:bg-[#1b3d5d] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Printer size={15} /> Descargar Informe Ejecutivo PDF
          </button>

          {canPurge && (
            <button
              onClick={() => setPurgeStep(1)}
              className="h-10 px-3.5 rounded-xl bg-red-600/10 hover:bg-red-600/20 text-red-600 border border-red-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={14} /> Purgar Simulados
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            toast.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)}><X size={14} /></button>
        </div>
      )}

      {/* Barra de Paquetes Offline .mjmreport + CSV */}
      <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--outline-color)] space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)]">
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${activeData.mode === 'offline' ? 'bg-amber-500/15 text-amber-600' : 'bg-emerald-500/15 text-emerald-600'}`}>
              {activeData.mode === 'offline' ? 'Consolidado Offline en Memoria' : 'Datos en Vivo (Firestore)'}
            </span>
            <span className="text-[var(--text-muted)] font-normal">
              Exporta reportes por sede o consolida hasta 4 archivos .mjmreport sin tocar la BD.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="h-9 px-3 rounded-xl border border-[var(--outline-color)] bg-[var(--background)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#234c74]"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" /> CSV Presupuesto
            </button>

            <label className="h-9 px-3 rounded-xl bg-[#f7931b] hover:bg-[#e58512] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <Upload size={14} /> Cargar .mjmreport
              <input type="file" multiple accept=".mjmreport,.json" onChange={handleImportReports} className="hidden" />
            </label>

            {consolidated && (
              <button
                onClick={() => {
                  setConsolidated(null);
                  setOfflinePackages([]);
                  setOfflineWarnings([]);
                }}
                className="h-9 px-3 rounded-xl border border-[var(--outline-color)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} /> Volver a Vivo
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {plantas.map((p) => (
            <button
              key={p.id}
              onClick={() => handleExportPlantPackage(p)}
              className="px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--outline-color)]/70 text-[11px] font-medium flex items-center gap-1.5 hover:border-[#234c74] cursor-pointer"
            >
              <Download size={12} className="text-[#234c74] dark:text-[#f7931b]" /> Exportar {p.nombre}
            </button>
          ))}
        </div>

        {offlineWarnings.length > 0 && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
            {offlineWarnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        )}
      </div>

      {/* Área Imprimible para Informe Ejecutivo PDF */}
      <div ref={printRef} className="space-y-6">
        {/* Encabezado solo visible al imprimir */}
        <div className="hidden print:block border-b-2 border-[#234c74] pb-3 mb-4">
          <h2 className="text-lg font-bold text-[#234c74]">
            {tenant?.nombre_empresa || 'MJM Metrología'} — Informe Ejecutivo de Comando
          </h2>
          <p className="text-xs text-slate-600">
            Fecha: {todayStr} · Alcance: {plantaFilter === 'all' ? 'Todas las Plantas' : getPlantaNombre(plantaFilter)} · IPC Proyectado: {ipcPct}% anual
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--outline-color)]">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Presupuesto 5 Años (Con IPC {ipcPct}%)
            </p>
            <p className="text-xl font-space font-black text-[#234c74] dark:text-[#f7931b] mt-1">
              {formatCOP(budget.grandTotalCOP)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Base sin IPC: {formatCOP(budget.grandBaseCOP)}
            </p>
          </div>

          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--outline-color)]">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Presupuesto Año {currentYear}
            </p>
            <p className="text-xl font-space font-black text-[var(--text-main)] mt-1">
              {formatCOP(budget.years[0]?.totalCOP || 0)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              {rcrRows.length} instrumentos en inventario
            </p>
          </div>

          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--outline-color)]">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Sugeridos para Cambio (RCR)
            </p>
            <p className={`text-xl font-space font-black mt-1 ${suggestedCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
              {suggestedCount} equipos
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              RCR &gt; 50%, &ge;3 correctivos o 2 NC seguidas
            </p>
          </div>

          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--outline-color)]">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Préstamos / Rotación Activa
            </p>
            <p className="text-xl font-space font-black text-sky-600 dark:text-sky-400 mt-1">
              {openLoans.length} abiertos
            </p>
            <p className={`text-[11px] mt-1 ${overdueLoansCount > 0 ? 'text-red-600 font-bold' : 'text-[var(--text-muted)]'}`}>
              {overdueLoansCount} vencidos de devolución
            </p>
          </div>
        </div>

        {/* Simulador IPC + Gráfico 5 Años */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-space font-bold uppercase tracking-wider text-[var(--text-main)] flex items-center gap-2">
                <TrendingUp size={16} className="text-[#f7931b]" /> Proyección Presupuestal 5 Años (COP)
              </h2>
              <div className="flex items-center gap-3 bg-[var(--background)] px-3 py-1.5 rounded-xl border border-[var(--outline-color)] print:hidden">
                <span className="text-[11px] font-bold text-[var(--text-muted)]">IPC Anual:</span>
                <input
                  type="range"
                  min="0"
                  max="15"
                  step="0.5"
                  value={ipcPct}
                  onChange={(e) => setIpcPct(Number(e.target.value))}
                  className="w-28 accent-[#f7931b] cursor-pointer"
                />
                <span className="font-mono text-xs font-black text-[#f7931b] w-11 text-right">{ipcPct}%</span>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 1000000)}M`} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatCOP(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Calibración" stackId="a" fill="#234c74" />
                  <Bar dataKey="Mantenimiento" stackId="a" fill="#f7931b" />
                  <Bar dataKey="Verificación" stackId="a" fill="#10b981" />
                  <Bar dataKey="Calificación" stackId="a" fill="#8b5cf6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-space font-bold uppercase tracking-wider text-[var(--text-main)]">
                Desglose Mensual
              </h3>
              <select
                value={selectedYearIdx}
                onChange={(e) => setSelectedYearIdx(Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--outline-color)] text-xs font-bold"
              >
                {budget.years.map((y, idx) => (
                  <option key={y.year} value={idx}>{y.year}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {MONTH_NAMES.map((mName, idx) => (
                <div key={mName} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--outline-color)]/40">
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">{mName}</span>
                  <span className="font-mono font-bold text-[11px] text-[var(--text-main)]">
                    {formatCOP(selectedYearData?.byMonth?.[idx] || 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tabla RCR Reparar vs Reemplazar */}
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-3">
          <h2 className="text-sm font-space font-bold uppercase tracking-wider text-[var(--text-main)] flex items-center gap-2">
            <AlertTriangle size={16} className="text-[#f7931b]" /> Índice Reparar vs. Reemplazar (RCR — Últimos 12 Meses)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--outline-color)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 px-3">Equipo</th>
                  <th className="py-2 px-3">Planta</th>
                  <th className="py-2 px-3">Correctivos 12m</th>
                  <th className="py-2 px-3">Reposición</th>
                  <th className="py-2 px-3">RCR</th>
                  <th className="py-2 px-3">Dictamen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--outline-color)]/40">
                {rcrRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--text-muted)]">
                      No hay instrumentos registrados en este alcance.
                    </td>
                  </tr>
                ) : (
                  rcrRows.map((row) => (
                    <tr key={row.instrumentId || row.codigoMJM}>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-[var(--text-main)]">{row.nombre}</p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">{row.codigoMJM}</p>
                      </td>
                      <td className="py-2.5 px-3">{getPlantaNombre(row.planta_id)}</td>
                      <td className="py-2.5 px-3 font-mono">
                        {formatCOP(row.correctivesCost12m)} ({row.correctivos12m})
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {row.valorReposicion ? formatCOP(row.valorReposicion) : 'N/D'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold">{row.rcrDisplay}</td>
                      <td className="py-2.5 px-3">
                        {row.suggestedReplacement ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-600 font-bold text-[10px]">
                            <ShieldAlert size={11} /> Sugerido para Cambio ({row.triggerReasons.join(', ')})
                          </span>
                        ) : row.semaforo === 'amarillo' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 font-bold text-[10px]">
                            En Observación (35%–50%)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 font-bold text-[10px]">
                            <CheckCircle2 size={11} /> Operación Rentable
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Radar de Préstamos y Rotación */}
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-3">
          <h2 className="text-sm font-space font-bold uppercase tracking-wider text-[var(--text-main)] flex items-center gap-2">
            <ArrowLeftRight size={16} className="text-sky-500" /> Radar de Préstamos y Traslados Abiertos
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--outline-color)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 px-3">Activo</th>
                  <th className="py-2 px-3">Origen / Destino</th>
                  <th className="py-2 px-3">Custodio</th>
                  <th className="py-2 px-3">Compromiso</th>
                  <th className="py-2 px-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--outline-color)]/40">
                {openLoans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                      Todos los equipos y herramientas están en pañol.
                    </td>
                  </tr>
                ) : (
                  openLoans.slice(0, 15).map((p) => {
                    const overdue = isLoanOverdue(p, todayStr);
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-bold text-[var(--text-main)]">
                          {p.activo_nombre} <span className="font-mono text-[10px] text-[var(--text-muted)]">({p.activo_codigo})</span>
                        </td>
                        <td className="py-2.5 px-3">
                          {getPlantaNombre(p.planta_origen_id)}
                          {p.planta_destino_id ? ` -> ${getPlantaNombre(p.planta_destino_id)}` : ''}
                        </td>
                        <td className="py-2.5 px-3">{p.recibido_por_nombre}</td>
                        <td className={`py-2.5 px-3 font-mono ${overdue ? 'text-red-600 font-bold' : ''}`}>
                          {p.fecha_compromiso} {overdue ? '(VENCIDO)' : ''}
                        </td>
                        <td className="py-2.5 px-3 font-bold">{p.estado}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal de Doble Confirmación para Purga en 1 Clic */}
      {purgeStep > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[var(--surface)] p-6 rounded-2xl border border-red-500/40 space-y-4">
            <div className="flex items-center gap-2 text-red-600 font-space font-bold text-base">
              <ShieldAlert size={20} />
              {purgeStep === 1 ? 'Confirmar Purga de Datos Simulados' : 'Confirmación Final Irreversible'}
            </div>
            <p className="text-xs text-[var(--text-main)] leading-relaxed">
              {purgeStep === 1
                ? 'Esta acción eliminará todos los registros marcados con es_simulado: true (Plantas 2, 3 y 4) en inventario, actividades, herramientas, préstamos y funcionarios. Los datos reales de Planta 1 permanecerán intactos.'
                : '¿Confirma definitivamente eliminar los registros simulados de Firestore en lotes de hasta 450 operaciones?'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPurgeStep(0)}
                disabled={purging}
                className="px-4 py-2 rounded-xl border border-[var(--outline-color)] text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              {purgeStep === 1 ? (
                <button
                  onClick={() => setPurgeStep(2)}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Continuar
                </button>
              ) : (
                <button
                  onClick={handlePurgeSimulated}
                  disabled={purging}
                  className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {purging ? 'Purgando...' : 'Sí, Purgar Simulados'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
