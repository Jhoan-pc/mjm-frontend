import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import {
  Barcode,
  Wrench,
  Users,
  ArrowLeftRight,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Printer,
  Plus,
  Edit3,
  Trash2,
  X,
  Search,
  Building2,
  RotateCcw,
  Lock
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { usePanolStore } from '../../store/panolStore';
import { encodeCode128 } from '../../utils/code128';
import {
  normalizeBarcode,
  isLoanOverdue,
  evaluateLoanEligibility,
  canOverrideLoan,
  canWritePanol,
  canDeletePanol
} from '../../utils/panolRules';

const Code128Barcode = ({ value, height = 44 }) => {
  const encoded = useMemo(() => encodeCode128(value), [value]);
  if (!encoded.valid) {
    return (
      <div className="text-[10px] font-mono text-slate-400 italic">Código inválido para Code128</div>
    );
  }

  const rects = [];
  let x = 0;
  encoded.bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push(<rect key={idx} x={x} y={0} width={w} height={height} fill="#0f172a" />);
    }
    x += w;
  });

  return (
    <div className="inline-flex flex-col items-center bg-white px-3 py-2 rounded-lg border border-slate-200">
      <svg
        viewBox={`0 0 ${encoded.totalWidth} ${height}`}
        className="w-full max-w-[220px]"
        style={{ height }}
        aria-label={`Código de barras ${encoded.normalized}`}
      >
        {rects}
      </svg>
      <span className="mt-1 font-mono text-[10px] font-bold tracking-[0.2em] text-slate-900">
        {encoded.normalized}
      </span>
    </div>
  );
};

export default function PanolPrestamos() {
  const { tenant, user, isSuperAdmin } = useAuthStore();
  const { instruments, activities, loadInstruments } = useInventoryStore();
  const {
    herramientas,
    funcionarios,
    prestamos,
    subscribePanol,
    addHerramienta,
    updateHerramienta,
    deleteHerramienta,
    addFuncionario,
    updateFuncionario,
    deleteFuncionario,
    createLoan,
    confirmPlantReceipt,
    returnLoan
  } = usePanolStore();

  const tenantId = tenant?.id;
  const plantas = useMemo(
    () =>
      tenant?.plantas?.length > 0
        ? tenant.plantas
        : [
            { id: 'planta-1', nombre: 'Planta 1 (Base Principal)' },
            { id: 'planta-2', nombre: 'Planta 2' },
            { id: 'planta-3', nombre: 'Planta 3' },
            { id: 'planta-4', nombre: 'Planta 4' }
          ],
    [tenant?.plantas]
  );

  const canWrite = canWritePanol(user, isSuperAdmin);
  const canDelete = canDeletePanol(user, isSuperAdmin);
  const canOverride = canOverrideLoan(user, isSuperAdmin);
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [activeTab, setActiveTab] = useState('despacho');
  const [toast, setToast] = useState(null);

  // ─── DESPACHO / ESCÁNER USB ───────────────────────────────────────
  const [scanInput, setScanInput] = useState('');
  const [selectedAsset, setSelectedAsset] = useState(null); // { tipo_activo: 'herramienta'|'instrumento', data }
  const [modalidad, setModalidad] = useState('funcionario'); // 'funcionario' | 'traslado_planta'
  const [selectedOfficerId, setSelectedOfficerId] = useState('');
  const [plantaOrigenId, setPlantaOrigenId] = useState(plantas[0]?.id || 'planta-1');
  const [plantaDestinoId, setPlantaDestinoId] = useState(plantas[1]?.id || 'planta-2');
  const [fechaCompromiso, setFechaCompromiso] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [overrideJustificacion, setOverrideJustificacion] = useState('');
  const [submittingLoan, setSubmittingLoan] = useState(false);

  // ─── FILTROS DE PRÉSTAMOS ─────────────────────────────────────────
  const [loanFilter, setLoanFilter] = useState('activos');
  const [loanSearch, setLoanSearch] = useState('');

  // ─── MODALES CRUD HERRAMIENTAS / FUNCIONARIOS / ETIQUETA ──────────
  const [toolModal, setToolModal] = useState(null);
  const [officerModal, setOfficerModal] = useState(null);
  const [printLabelItem, setPrintLabelItem] = useState(null);
  const printRef = useRef(null);

  const handlePrintLabel = useReactToPrint({
    contentRef: printRef,
    documentTitle: printLabelItem ? `Etiqueta-${printLabelItem.codigo}` : 'Etiqueta-MJM'
  });

  useEffect(() => {
    if (!tenantId) return;
    const unsubPanol = subscribePanol(tenantId);
    const unsubInst = loadInstruments(tenantId);
    return () => {
      unsubPanol?.();
      if (typeof unsubInst === 'function') unsubInst();
    };
  }, [tenantId, subscribePanol, loadInstruments]);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const getPlantaNombre = (plantaId) =>
    plantas.find((p) => p.id === plantaId)?.nombre || plantaId || 'N/A';

  // ─── BÚSQUEDA UNIFICADA POR CÓDIGO DE BARRAS / ESCÁNER USB ────────
  const handleBarcodeLookup = (rawCode) => {
    const code = normalizeBarcode(rawCode ?? scanInput);
    if (!code) return;

    const tool = herramientas.find((h) => normalizeBarcode(h.codigo_barras) === code);
    if (tool) {
      setSelectedAsset({ tipo_activo: 'herramienta', data: tool });
      setPlantaOrigenId(tool.planta_duena_id || plantas[0]?.id);
      setOverrideJustificacion('');
      showToast('info', `Herramienta detectada: ${tool.nombre} (${code})`);
      return;
    }

    const inst = instruments.find(
      (i) => normalizeBarcode(i.codigoMJM || i.codigo) === code
    );
    if (inst) {
      setSelectedAsset({ tipo_activo: 'instrumento', data: inst });
      setPlantaOrigenId(inst.planta_id || plantas[0]?.id);
      setOverrideJustificacion('');
      showToast('info', `Instrumento detectado: ${inst.nombre} (${code})`);
      return;
    }

    const officer = funcionarios.find(
      (f) => normalizeBarcode(f.documento_o_codigo) === code
    );
    if (officer) {
      setSelectedOfficerId(officer.id);
      setModalidad('funcionario');
      showToast('info', `Funcionario identificado: ${officer.nombre}`);
      return;
    }

    showToast('error', `No se encontró ningún activo ni funcionario con código "${code}".`);
  };

  const eligibility = useMemo(() => {
    if (!selectedAsset) return null;
    const liveData =
      selectedAsset.tipo_activo === 'herramienta'
        ? herramientas.find((h) => h.id === selectedAsset.data.id) || selectedAsset.data
        : instruments.find((i) => i.id === selectedAsset.data.id) || selectedAsset.data;

    return evaluateLoanEligibility({
      tipo_activo: selectedAsset.tipo_activo,
      activo: liveData,
      activities,
      todayStr
    });
  }, [selectedAsset, herramientas, instruments, activities, todayStr]);

  const handleDispatchLoan = async (e) => {
    e.preventDefault();
    if (!canWrite || !selectedAsset || !eligibility) return;

    if (!eligibility.allowed) {
      if (!eligibility.overrideAllowed || !canOverride) {
        showToast('error', eligibility.message);
        return;
      }
      if (!overrideJustificacion.trim()) {
        showToast('error', 'Debe ingresar una justificación escrita para autorizar el override.');
        return;
      }
    }

    const officer = funcionarios.find((f) => f.id === selectedOfficerId);
    if (modalidad === 'funcionario' && !officer) {
      showToast('error', 'Seleccione el funcionario custodio que recibe el activo.');
      return;
    }
    if (modalidad === 'traslado_planta' && plantaOrigenId === plantaDestinoId) {
      showToast('error', 'La planta destino debe ser diferente a la planta de origen.');
      return;
    }

    setSubmittingLoan(true);
    try {
      const activo = selectedAsset.data;
      const activoCodigo =
        selectedAsset.tipo_activo === 'herramienta'
          ? activo.codigo_barras
          : activo.codigoMJM || activo.codigo;

      const overridePayload =
        !eligibility.allowed && eligibility.overrideAllowed && canOverride
          ? {
              autorizado_por: user?.nombre || user?.email || 'Administrador',
              justificacion: overrideJustificacion.trim(),
              fecha: new Date().toISOString()
            }
          : undefined;

      await createLoan({
        tenantId,
        tipo_activo: selectedAsset.tipo_activo,
        activo_id: activo.id,
        activo_codigo: activoCodigo,
        activo_nombre: activo.nombre,
        modalidad,
        planta_origen_id: plantaOrigenId,
        planta_destino_id: modalidad === 'traslado_planta' ? plantaDestinoId : undefined,
        planta_destino_nombre:
          modalidad === 'traslado_planta' ? getPlantaNombre(plantaDestinoId) : undefined,
        entregado_por: user?.nombre || user?.email || 'Pañolero',
        recibido_por_id:
          modalidad === 'funcionario' ? officer.id : `planta-${plantaDestinoId}`,
        recibido_por_nombre:
          modalidad === 'funcionario'
            ? `${officer.nombre} (${officer.grado_o_cargo})`
            : `Responsable ${getPlantaNombre(plantaDestinoId)}`,
        fecha_compromiso: fechaCompromiso,
        override_supervisor: overridePayload,
        es_simulado: activo.es_simulado
      });

      setSelectedAsset(null);
      setScanInput('');
      setOverrideJustificacion('');
      showToast('success', 'Préstamo registrado atómicamente con trazabilidad Code128.');
    } catch (err) {
      showToast('error', err.message || 'No se pudo registrar el préstamo.');
    } finally {
      setSubmittingLoan(false);
    }
  };

  // ─── FILTROS DE PRÉSTAMOS ─────────────────────────────────────────
  const filteredLoans = useMemo(() => {
    return prestamos.filter((p) => {
      const overdue = isLoanOverdue(p, todayStr);
      if (loanFilter === 'activos' && p.estado === 'devuelto') return false;
      if (loanFilter === 'transito' && p.estado !== 'en_transito') return false;
      if (loanFilter === 'otra_planta' && p.estado !== 'recibido_otra_planta') return false;
      if (loanFilter === 'vencidos' && !overdue) return false;
      if (loanFilter === 'devueltos' && p.estado !== 'devuelto') return false;

      if (loanSearch.trim()) {
        const q = loanSearch.toLowerCase();
        return (
          (p.activo_codigo || '').toLowerCase().includes(q) ||
          (p.activo_nombre || '').toLowerCase().includes(q) ||
          (p.recibido_por_nombre || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [prestamos, loanFilter, loanSearch, todayStr]);

  const stats = useMemo(() => {
    const openLoans = prestamos.filter((p) => p.estado !== 'devuelto');
    return {
      herramientas: herramientas.length,
      enPrestamo: openLoans.length,
      enTransito: prestamos.filter((p) => p.estado === 'en_transito' || p.estado === 'recibido_otra_planta').length,
      vencidos: openLoans.filter((p) => isLoanOverdue(p, todayStr)).length
    };
  }, [herramientas.length, prestamos, todayStr]);

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-300">
      {/* Cabecera */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-[#f7931b]">
            <Barcode size={14} /> Control de Pañol, Herramientas y Rotación Multi-Planta
          </div>
          <h1 className="text-xl md:text-2xl font-space font-black text-[var(--text-main)] tracking-tight mt-1">
            Pañol &amp; Préstamos Code128
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Trazabilidad por escáner USB, traslado entre sedes y bloqueo metrológico Poka-Yoke.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Herramientas', val: stats.herramientas, color: 'text-[var(--text-main)]' },
            { label: 'Préstamos Abiertos', val: stats.enPrestamo, color: 'text-sky-600 dark:text-sky-400' },
            { label: 'Entre Plantas', val: stats.enTransito, color: 'text-amber-600 dark:text-amber-400' },
            { label: 'Vencidos', val: stats.vencidos, color: stats.vencidos > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600' }
          ].map((k) => (
            <div key={k.label} className="px-3.5 py-2 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]/60">
              <p className="text-[9px] font-mono uppercase tracking-wider text-[var(--text-muted)]">{k.label}</p>
              <p className={`text-lg font-space font-black ${k.color}`}>{k.val}</p>
            </div>
          ))}
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            toast.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              : toast.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100"><X size={14} /></button>
        </div>
      )}

      {!canWrite && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium flex items-center gap-2">
          <Lock size={14} /> Modo solo lectura para su rol ({user?.rol || 'consulta'}). Puede inspeccionar trazabilidad y etiquetas Code128.
        </div>
      )}

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'despacho', label: 'Despacho & Escáner USB', icon: <ScanLine size={15} /> },
          { id: 'prestamos', label: `Préstamos y Traslados (${stats.enPrestamo})`, icon: <ArrowLeftRight size={15} /> },
          { id: 'herramientas', label: `Herramientas de Mano (${herramientas.length})`, icon: <Wrench size={15} /> },
          { id: 'funcionarios', label: `Funcionarios (${funcionarios.length})`, icon: <Users size={15} /> }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#234c74] text-white border-[#234c74] shadow-sm'
                : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--outline-color)] hover:text-[var(--text-main)]'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* ─── TAB 1: DESPACHO & ESCÁNER USB ─── */}
      {activeTab === 'despacho' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-main)]">
              <ScanLine size={16} className="text-[#f7931b]" /> Lectura Code128 (Escáner USB o Manual)
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleBarcodeLookup();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Escanee código de activo o carnet..."
                className="flex-1 h-11 px-3.5 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-sm font-mono uppercase text-[var(--text-main)] outline-none focus:border-[#234c74]"
              />
              <button
                type="submit"
                className="px-4 h-11 rounded-xl bg-[#234c74] hover:bg-[#1b3d5d] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Buscar
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-[var(--outline-color)]/40">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Selección rápida desde catálogo
              </p>
              <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-1">
                {herramientas.slice(0, 10).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleBarcodeLookup(h.codigo_barras)}
                    className="p-2.5 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]/60 hover:border-[#f7931b] text-left flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--text-main)]">{h.nombre}</p>
                      <p className="text-[10px] font-mono text-[var(--text-muted)]">
                        Herramienta · {h.codigo_barras} · {getPlantaNombre(h.planta_duena_id)}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-500/10 text-[var(--text-main)]">
                      {h.estado}
                    </span>
                  </button>
                ))}
                {instruments.slice(0, 8).map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => handleBarcodeLookup(i.codigoMJM || i.codigo)}
                    className="p-2.5 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]/60 hover:border-[#234c74] text-left flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--text-main)]">{i.nombre}</p>
                      <p className="text-[10px] font-mono text-[var(--text-muted)]">
                        ISO 10012 · {i.codigoMJM || i.codigo} · {getPlantaNombre(i.planta_id || 'planta-1')}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-300">
                      {i.estado || 'Activo'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleDispatchLoan}
            className="lg:col-span-7 bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-space font-bold uppercase tracking-wider text-[var(--text-main)]">
                Orden de Despacho / Traslado
              </h2>
              {selectedAsset && (
                <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b]">
                  {selectedAsset.tipo_activo === 'instrumento' ? 'Instrumento ISO 10012' : 'Herramienta de Mano'}
                </span>
              )}
            </div>

            {!selectedAsset ? (
              <div className="py-14 text-center border-2 border-dashed border-[var(--outline-color)] rounded-2xl text-xs text-[var(--text-muted)]">
                Escanee o seleccione un instrumento o herramienta para validar disponibilidad Poka-Yoke.
              </div>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-main)]">{selectedAsset.data.nombre}</p>
                    <p className="text-xs font-mono text-[var(--text-muted)]">
                      Código:{' '}
                      {selectedAsset.tipo_activo === 'herramienta'
                        ? selectedAsset.data.codigo_barras
                        : selectedAsset.data.codigoMJM || selectedAsset.data.codigo}
                    </p>
                  </div>
                  <Code128Barcode
                    value={
                      selectedAsset.tipo_activo === 'herramienta'
                        ? selectedAsset.data.codigo_barras
                        : selectedAsset.data.codigoMJM || selectedAsset.data.codigo
                    }
                    height={34}
                  />
                </div>

                {/* Semáforo Poka-Yoke */}
                {eligibility && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                      eligibility.allowed
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {eligibility.allowed ? (
                      <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 space-y-2">
                      <p className="font-semibold">{eligibility.message}</p>
                      {!eligibility.allowed && eligibility.overrideAllowed && (
                        canOverride ? (
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider mb-1">
                              Autorización Override Supervisor (Obligatoria)
                            </label>
                            <textarea
                              rows={2}
                              value={overrideJustificacion}
                              onChange={(e) => setOverrideJustificacion(e.target.value)}
                              placeholder="Justifique por qué autoriza la salida de un equipo vencido o No Conforme..."
                              className="w-full p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-red-400/50 text-xs text-[var(--text-main)] outline-none"
                            />
                          </div>
                        ) : (
                          <p className="text-[11px] font-bold">
                            Bloqueo estricto: su rol no puede autorizar override metrológico. Contacte al Administrador.
                          </p>
                        )
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                      Modalidad de Salida
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setModalidad('funcionario')}
                        className={`h-10 rounded-xl border text-xs font-bold cursor-pointer ${
                          modalidad === 'funcionario'
                            ? 'bg-[#234c74] text-white border-[#234c74]'
                            : 'bg-[var(--background)] border-[var(--outline-color)] text-[var(--text-muted)]'
                        }`}
                      >
                        A Funcionario
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalidad('traslado_planta')}
                        className={`h-10 rounded-xl border text-xs font-bold cursor-pointer ${
                          modalidad === 'traslado_planta'
                            ? 'bg-[#f7931b] text-white border-[#f7931b]'
                            : 'bg-[var(--background)] border-[var(--outline-color)] text-[var(--text-muted)]'
                        }`}
                      >
                        Entre Plantas
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                      Fecha Compromiso Devolución
                    </label>
                    <input
                      type="date"
                      value={fechaCompromiso}
                      onChange={(e) => setFechaCompromiso(e.target.value)}
                      required
                      className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-xs text-[var(--text-main)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                      Planta Origen
                    </label>
                    <select
                      value={plantaOrigenId}
                      onChange={(e) => setPlantaOrigenId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-xs text-[var(--text-main)]"
                    >
                      {plantas.map((p) => (
                        <option key={p.id} value={p.id}>{p.nombre}</option>
                      ))}
                    </select>
                  </div>

                  {modalidad === 'funcionario' ? (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                        Funcionario que Recibe *
                      </label>
                      <select
                        value={selectedOfficerId}
                        onChange={(e) => setSelectedOfficerId(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-xs text-[var(--text-main)]"
                      >
                        <option value="">Seleccione funcionario...</option>
                        {funcionarios.filter((f) => f.activo !== false).map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nombre} · {f.grado_o_cargo} ({f.documento_o_codigo})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                        Planta Destino *
                      </label>
                      <select
                        value={plantaDestinoId}
                        onChange={(e) => setPlantaDestinoId(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-xs text-[var(--text-main)]"
                      >
                        {plantas.map((p) => (
                          <option key={p.id} value={p.id}>{p.nombre}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedAsset(null)}
                    className="px-4 h-10 rounded-xl border border-[var(--outline-color)] text-xs font-bold text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      !canWrite ||
                      submittingLoan ||
                      (!eligibility?.allowed && (!eligibility?.overrideAllowed || !canOverride))
                    }
                    className="px-5 h-10 rounded-xl bg-[#234c74] hover:bg-[#1b3d5d] disabled:opacity-40 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    {submittingLoan ? 'Registrando...' : 'Confirmar Salida'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* ─── TAB 2: PRÉSTAMOS Y TRASLADOS ─── */}
      {activeTab === 'prestamos' && (
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'activos', label: 'Abiertos' },
                { id: 'transito', label: 'En Tránsito' },
                { id: 'otra_planta', label: 'En Otra Planta' },
                { id: 'vencidos', label: 'Vencidos' },
                { id: 'devueltos', label: 'Historial Devueltos' }
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setLoanFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    loanFilter === f.id
                      ? 'bg-[#234c74] text-white border-[#234c74]'
                      : 'bg-[var(--background)] border-[var(--outline-color)] text-[var(--text-muted)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative w-full md:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={loanSearch}
                onChange={(e) => setLoanSearch(e.target.value)}
                placeholder="Buscar código, equipo o custodio..."
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] text-xs text-[var(--text-main)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--outline-color)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Activo</th>
                  <th className="py-2.5 px-3">Modalidad &amp; Ruta</th>
                  <th className="py-2.5 px-3">Entrega / Recibe</th>
                  <th className="py-2.5 px-3">Compromiso</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--outline-color)]/40">
                {filteredLoans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      Sin movimientos en esta vista.
                    </td>
                  </tr>
                ) : (
                  filteredLoans.map((p) => {
                    const overdue = isLoanOverdue(p, todayStr);
                    return (
                      <tr key={p.id} className="hover:bg-[var(--background)]/60">
                        <td className="py-3 px-3">
                          <p className="font-bold text-[var(--text-main)]">{p.activo_nombre}</p>
                          <p className="font-mono text-[10px] text-[var(--text-muted)]">
                            {p.activo_codigo} · {p.tipo_activo}
                          </p>
                          {p.override_supervisor && (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 text-[9px] font-bold">
                              <ShieldAlert size={10} /> Override: {p.override_supervisor.autorizado_por}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-[var(--text-main)]">
                            {p.modalidad === 'traslado_planta' ? 'Traslado entre Plantas' : 'Préstamo a Funcionario'}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                            <Building2 size={11} />
                            {getPlantaNombre(p.planta_origen_id)}
                            {p.planta_destino_id ? ` -> ${getPlantaNombre(p.planta_destino_id)}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-[var(--text-main)] font-medium">Recibe: {p.recibido_por_nombre}</p>
                          <p className="text-[10px] text-[var(--text-muted)]">Entregó: {p.entregado_por}</p>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <span className={overdue ? 'text-red-600 font-bold' : 'text-[var(--text-main)]'}>
                            {p.fecha_compromiso}
                          </span>
                          {overdue && (
                            <span className="block text-[9px] text-red-600 font-bold uppercase">Vencido</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.estado === 'devuelto'
                                ? 'bg-emerald-500/10 text-emerald-600'
                                : p.estado === 'en_transito'
                                ? 'bg-amber-500/10 text-amber-600'
                                : p.estado === 'recibido_otra_planta'
                                ? 'bg-sky-500/10 text-sky-600'
                                : 'bg-blue-500/10 text-blue-600'
                            }`}
                          >
                            <Clock size={10} /> {p.estado}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right space-x-2">
                          {canWrite && p.estado === 'en_transito' && (
                            <button
                              onClick={() =>
                                confirmPlantReceipt({
                                  tenantId,
                                  loanId: p.id,
                                  plantaDestinoNombre: getPlantaNombre(p.planta_destino_id)
                                })
                                  .then(() => showToast('success', 'Recepción en planta destino confirmada.'))
                                  .catch((err) => showToast('error', err.message))
                              }
                              className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Confirmar Recepción
                            </button>
                          )}
                          {canWrite && p.estado !== 'devuelto' && (
                            <button
                              onClick={() =>
                                returnLoan({ tenantId, loanId: p.id, plantas })
                                  .then(() => showToast('success', 'Devolución registrada y activo liberado.'))
                                  .catch((err) => showToast('error', err.message))
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw size={11} /> Devolver
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB 3: HERRAMIENTAS DE MANO ─── */}
      {activeTab === 'herramientas' && (
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--text-muted)]">
              Inventario liviano de activos no asegurables (sin Hoja de Vida ISO 10012 ni calibraciones).
            </p>
            {canWrite && (
              <button
                onClick={() =>
                  setToolModal({
                    codigo_barras: `HER-${String(herramientas.length + 1).padStart(3, '0')}`,
                    nombre: '',
                    marca: '',
                    planta_duena_id: plantas[0]?.id || 'planta-1',
                    estado: 'En Pañol',
                    valor_reposicion: ''
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Nueva Herramienta
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--outline-color)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Código</th>
                  <th className="py-2.5 px-3">Herramienta</th>
                  <th className="py-2.5 px-3">Planta Dueña</th>
                  <th className="py-2.5 px-3">Ubicación Actual</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--outline-color)]/40">
                {herramientas.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-3 font-mono font-bold text-[var(--text-main)]">{h.codigo_barras}</td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-[var(--text-main)]">{h.nombre}</p>
                      <p className="text-[10px] text-[var(--text-muted)]">{h.marca || 'Genérica'}</p>
                    </td>
                    <td className="py-3 px-3">{getPlantaNombre(h.planta_duena_id)}</td>
                    <td className="py-3 px-3 text-[var(--text-muted)]">{h.ubicacion_actual}</td>
                    <td className="py-3 px-3 font-bold">{h.estado}</td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button
                        onClick={() =>
                          setPrintLabelItem({
                            codigo: h.codigo_barras,
                            titulo: h.nombre,
                            subtitulo: getPlantaNombre(h.planta_duena_id)
                          })
                        }
                        title="Imprimir etiqueta Code128"
                        className="p-1.5 rounded-lg border border-[var(--outline-color)] hover:border-[#234c74] cursor-pointer"
                      >
                        <Printer size={13} />
                      </button>
                      {canWrite && (
                        <button
                          onClick={() => setToolModal(h)}
                          className="p-1.5 rounded-lg border border-[var(--outline-color)] hover:border-[#f7931b] cursor-pointer"
                        >
                          <Edit3 size={13} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => {
                            if (window.confirm(`¿Eliminar herramienta "${h.nombre || h.codigo}"?`)) {
                              deleteHerramienta(tenantId, h.id).catch((err) => alert(err?.message || 'Error al eliminar herramienta.'));
                            }
                          }}
                          className="p-1.5 rounded-lg border border-red-500/30 text-red-600 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB 4: FUNCIONARIOS ─── */}
      {activeTab === 'funcionarios' && (
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--text-muted)]">
              Directorio de custodios y personal habilitado para recepción de equipos y herramientas.
            </p>
            {canWrite && (
              <button
                onClick={() =>
                  setOfficerModal({
                    nombre: '',
                    grado_o_cargo: '',
                    documento_o_codigo: `CARNET-${String(funcionarios.length + 1).padStart(3, '0')}`,
                    planta_id: plantas[0]?.id || 'planta-1',
                    activo: true
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Nuevo Funcionario
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--outline-color)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Código Carnet</th>
                  <th className="py-2.5 px-3">Nombre</th>
                  <th className="py-2.5 px-3">Grado / Cargo</th>
                  <th className="py-2.5 px-3">Planta Base</th>
                  <th className="py-2.5 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--outline-color)]/40">
                {funcionarios.map((f) => (
                  <tr key={f.id}>
                    <td className="py-3 px-3 font-mono font-bold text-[var(--text-main)]">{f.documento_o_codigo}</td>
                    <td className="py-3 px-3 font-bold text-[var(--text-main)]">{f.nombre}</td>
                    <td className="py-3 px-3">{f.grado_o_cargo}</td>
                    <td className="py-3 px-3">{getPlantaNombre(f.planta_id)}</td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button
                        onClick={() =>
                          setPrintLabelItem({
                            codigo: f.documento_o_codigo,
                            titulo: f.nombre,
                            subtitulo: `${f.grado_o_cargo} · ${getPlantaNombre(f.planta_id)}`
                          })
                        }
                        title="Imprimir carnet Code128"
                        className="p-1.5 rounded-lg border border-[var(--outline-color)] cursor-pointer"
                      >
                        <Printer size={13} />
                      </button>
                      {canWrite && (
                        <button
                          onClick={() => setOfficerModal(f)}
                          className="p-1.5 rounded-lg border border-[var(--outline-color)] cursor-pointer"
                        >
                          <Edit3 size={13} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => {
                            if (window.confirm(`¿Eliminar funcionario "${f.nombre}"?`)) {
                              deleteFuncionario(tenantId, f.id).catch((err) => alert(err?.message || 'Error al eliminar funcionario.'));
                            }
                          }}
                          className="p-1.5 rounded-lg border border-red-500/30 text-red-600 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── MODAL HERRAMIENTA ─── */}
      {toolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (toolModal.id) {
                  const { id, ...rest } = toolModal;
                  await updateHerramienta(tenantId, id, rest);
                } else {
                  await addHerramienta(tenantId, toolModal);
                }
                setToolModal(null);
                showToast('success', 'Herramienta guardada en pañol.');
              } catch (err) {
                showToast('error', err.message);
              }
            }}
            className="w-full max-w-md bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-3 text-xs"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-space font-bold text-sm text-[var(--text-main)]">
                {toolModal.id ? 'Editar Herramienta' : 'Registrar Herramienta de Mano'}
              </h3>
              <button type="button" onClick={() => setToolModal(null)}><X size={16} /></button>
            </div>
            <input
              required
              value={toolModal.codigo_barras}
              onChange={(e) => setToolModal({ ...toolModal, codigo_barras: e.target.value })}
              placeholder="Código Code128 (ej: HER-001)"
              className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] font-mono uppercase"
            />
            <input
              required
              value={toolModal.nombre}
              onChange={(e) => setToolModal({ ...toolModal, nombre: e.target.value })}
              placeholder="Nombre (ej: Llave de Tubos 14 pulgadas)"
              className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={toolModal.marca || ''}
                onChange={(e) => setToolModal({ ...toolModal, marca: e.target.value })}
                placeholder="Marca"
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              />
              <select
                value={toolModal.planta_duena_id}
                onChange={(e) => setToolModal({ ...toolModal, planta_duena_id: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              >
                {plantas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={toolModal.estado}
                onChange={(e) => setToolModal({ ...toolModal, estado: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              >
                {['En Pañol', 'Dañada', 'De Baja'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                value={toolModal.valor_reposicion ?? ''}
                onChange={(e) => setToolModal({ ...toolModal, valor_reposicion: e.target.value })}
                placeholder="Reposición COP (opcional)"
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setToolModal(null)} className="px-4 py-2 rounded-xl border border-[var(--outline-color)]">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#234c74] text-white font-bold">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {/* ─── MODAL FUNCIONARIO ─── */}
      {officerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (officerModal.id) {
                  const { id, ...rest } = officerModal;
                  await updateFuncionario(tenantId, id, rest);
                } else {
                  await addFuncionario(tenantId, officerModal);
                }
                setOfficerModal(null);
                showToast('success', 'Funcionario guardado correctamente.');
              } catch (err) {
                showToast('error', err.message);
              }
            }}
            className="w-full max-w-md bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-3 text-xs"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-space font-bold text-sm text-[var(--text-main)]">
                {officerModal.id ? 'Editar Funcionario' : 'Registrar Funcionario'}
              </h3>
              <button type="button" onClick={() => setOfficerModal(null)}><X size={16} /></button>
            </div>
            <input
              required
              value={officerModal.documento_o_codigo}
              onChange={(e) => setOfficerModal({ ...officerModal, documento_o_codigo: e.target.value })}
              placeholder="Código de Carnet / Documento"
              className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)] font-mono uppercase"
            />
            <input
              required
              value={officerModal.nombre}
              onChange={(e) => setOfficerModal({ ...officerModal, nombre: e.target.value })}
              placeholder="Nombre Completo"
              className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={officerModal.grado_o_cargo}
                onChange={(e) => setOfficerModal({ ...officerModal, grado_o_cargo: e.target.value })}
                placeholder="Grado o Cargo"
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              />
              <select
                value={officerModal.planta_id}
                onChange={(e) => setOfficerModal({ ...officerModal, planta_id: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-[var(--background)] border border-[var(--outline-color)]"
              >
                {plantas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOfficerModal(null)} className="px-4 py-2 rounded-xl border border-[var(--outline-color)]">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#234c74] text-white font-bold">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {/* ─── MODAL IMPRESIÓN ETIQUETA CODE128 ─── */}
      {printLabelItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--surface)] p-5 rounded-2xl border border-[var(--outline-color)] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-space font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#f7931b]" /> Etiqueta Code128
              </h3>
              <button onClick={() => setPrintLabelItem(null)}><X size={16} /></button>
            </div>

            <div ref={printRef} className="p-4 bg-white text-slate-900 rounded-xl border border-slate-300 flex flex-col items-center text-center">
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#234c74]">
                {tenant?.nombre_empresa || 'MJM Metrología'}
              </p>
              <p className="text-xs font-bold mt-1">{printLabelItem.titulo}</p>
              <p className="text-[10px] text-slate-500 mb-2">{printLabelItem.subtitulo}</p>
              <Code128Barcode value={printLabelItem.codigo} height={46} />
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setPrintLabelItem(null)} className="px-4 py-2 rounded-xl border border-[var(--outline-color)] text-xs">Cerrar</button>
              <button onClick={handlePrintLabel} className="px-4 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Printer size={14} /> Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
