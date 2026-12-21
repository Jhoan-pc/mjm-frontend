import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Send,
  RefreshCw,
  CheckCircle2,
  Printer,
  Copy,
  AlertTriangle,
  Trash2,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Percent,
  Layers,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import {
  ErpActionModal,
  ErpDataTable,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import {
  calcularDeltasVersionesCotizacion,
  calcularHojaCosteo,
  calcularTotalesCotizacion,
  evaluarPulsoComercial,
  resolverUmbralesMargen,
} from '../../../utils/erpCore';
import {
  acceptCotizacionAndCreateOS,
  createCotizacionBorrador,
  transitionCotizacionRemote,
  updateCotizacionDraft,
} from '../../../services/erpService';

const PLAZO_MAP = { anticipado: 0, contado: 0, contra_entrega: 0, credito_30: 30, credito_60: 60, hitos: 30 };
const PULSO_LABELS = {
  caliente: 'Caliente',
  tibio: 'Tibio',
  no_abierta: 'Sin abrir',
  en_espera: 'En espera',
  vigente: 'Vigente',
  por_vencer: 'Por vencer',
  vencida: 'Vencida',
  requiere_seguimiento: 'Requiere seguimiento',
  cerrada: 'Cerrada',
};
const PLAZO_LABELS = {
  anticipado: 'Anticipado',
  contado: 'Contado',
  contra_entrega: 'Contra entrega',
  credito_30: 'Crédito 30 días',
  credito_60: 'Crédito 60 días',
  hitos: 'Por hitos',
};

export default function ErpCotizador() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { clientes, oportunidades, catalogo, cotizaciones, parametros } = useErpBootstrap();

  const [mode, setMode] = useState('list'); // 'list' | 'editor'
  const [selectedCotId, setSelectedCotId] = useState(null);
  const [clienteId, setClienteId] = useState('');
  const [oportunidadId, setOportunidadId] = useState('');
  const [lineaPrincipal, setLineaPrincipal] = useState('calibracion');
  const [condicionesPago, setCondicionesPago] = useState('contado');
  const [plazoHitosManual, setPlazoHitosManual] = useState(30);
  const [descuentoPct, setDescuentoPct] = useState(0);
  const [ivaPct, setIvaPct] = useState(19);
  const [validezDias, setValidezDias] = useState(15);
  const [requierePagoPrevioEntrega, setRequierePagoPrevioEntrega] = useState(false);
  const [notas, setNotas] = useState('');

  const [costoDirectoManual, setCostoDirectoManual] = useState(0);
  const [gastoAsociadoManual, setGastoAsociadoManual] = useState(0);
  const [colchonPct, setColchonPct] = useState(0);
  const [modoMacro, setModoMacro] = useState(false);
  const [motivoMacro, setMotivoMacro] = useState('');
  const [justificacionRojo, setJustificacionRojo] = useState('');
  const [showCosteo, setShowCosteo] = useState(false);

  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [versionModal, setVersionModal] = useState({ open: false, motivo: 'Ajuste por negociación' });

  const selectedCot = useMemo(() => (cotizaciones || []).find((c) => c.id === selectedCotId) || null, [cotizaciones, selectedCotId]);
  const hijosCatalogo = useMemo(() => (catalogo || []).filter((c) => c.tipo === 'hijo'), [catalogo]);

  const isEditable = !selectedCot || selectedCot.estado === 'borrador';

  const basePrevia = useMemo(() => calcularTotalesCotizacion({ items, descuentoPct, ivaPct, condicionesPago }, parametros).baseNetaCOP, [items, descuentoPct, ivaPct, condicionesPago, parametros]);

  const hojaCosteo = useMemo(() => {
    const costoItems = items.reduce((acc, it) => acc + Math.max(0, Number(it.costoEstimadoCOP) || 0) * Math.max(1, Number(it.cantidad) || 1), 0);
    const umbrales = resolverUmbralesMargen(items, parametros?.margenesPorLinea, lineaPrincipal);
    const plazoDias = condicionesPago === 'hitos' ? Math.max(0, Number(plazoHitosManual) || 0) : (PLAZO_MAP[condicionesPago] ?? 0);
    return calcularHojaCosteo({
      costosDirectos: [{ categoria: 'mano_obra', descripcion: 'Ejecución + ítems', montoCOP: costoItems + Number(costoDirectoManual || 0) }],
      gastosAsociados: [{ categoria: 'viaticos', descripcion: 'Gastos asociados', montoCOP: Number(gastoAsociadoManual || 0) }],
      gastosIndirectosPct: parametros?.gastosIndirectosPct ?? 10,
      colchonImprevistosPct: colchonPct,
      plazoPagoDias: plazoDias,
      tasaFinancieraMensualPct: parametros?.tasaFinancieraMensualPct ?? 1.5,
      baseSimuladaCOP: basePrevia,
      margenObjetivoLineaPct: umbrales.margenObjetivoLineaPct,
      margenMinimoLineaPct: umbrales.margenMinimoLineaPct,
      modoNegociacionMacro: modoMacro,
      margenMacroPisoRatio: parametros?.margenMacroPisoRatio ?? 0.5,
      justificacionSacrificioMargen: justificacionRojo,
      motivoNegociacionMacro: motivoMacro,
    });
  }, [items, lineaPrincipal, parametros, costoDirectoManual, gastoAsociadoManual, colchonPct, condicionesPago, plazoHitosManual, basePrevia, modoMacro, justificacionRojo, motivoMacro]);

  const totales = useMemo(
    () => calcularTotalesCotizacion({ items, descuentoPct, ivaPct, condicionesPago, hojaCosteo }, parametros),
    [items, descuentoPct, ivaPct, condicionesPago, hojaCosteo, parametros]
  );

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const startNewCotizacion = () => {
    setSelectedCotId(null);
    setClienteId('');
    setOportunidadId('');
    setLineaPrincipal('calibracion');
    setCondicionesPago('contado');
    setPlazoHitosManual(30);
    setDescuentoPct(0);
    setIvaPct(19);
    setValidezDias(15);
    setRequierePagoPrevioEntrega(false);
    setNotas('');
    setCostoDirectoManual(0);
    setGastoAsociadoManual(0);
    setColchonPct(0);
    setModoMacro(false);
    setMotivoMacro('');
    setJustificacionRojo('');
    setItems([]);
    setMode('editor');
  };

  const loadCotizacionIntoForm = (c) => {
    setSelectedCotId(c.id);
    setClienteId(c.clienteId || '');
    setOportunidadId(c.oportunidadId || '');
    setLineaPrincipal(c.lineaPrincipal || 'calibracion');
    setCondicionesPago(c.condicionesPago || 'contado');
    setDescuentoPct(c.descuentoPct || 0);
    setIvaPct(c.ivaPct ?? 19);
    setValidezDias(c.validezDias || 15);
    setRequierePagoPrevioEntrega(Boolean(c.requierePagoPrevioEntrega));
    setNotas(c.notas || '');
    setItems(c.items || []);
    setCostoDirectoManual(c.hojaCosteo?.costoDirectoExtraCOP ?? 0);
    setGastoAsociadoManual(c.hojaCosteo?.gastoAsociadoManualCOP ?? 0);
    setColchonPct(c.hojaCosteo?.colchonImprevistosPct ?? 0);
    setPlazoHitosManual(c.hojaCosteo?.plazoPagoDias ?? 30);
    setModoMacro(Boolean(c.hojaCosteo?.modoNegociacionMacro));
    setMotivoMacro(c.hojaCosteo?.motivoNegociacionMacro || '');
    setJustificacionRojo(c.hojaCosteo?.justificacionSacrificioMargen || '');
    setMode('editor');
  };

  const handleAddItemFromCatalog = (hijoId) => {
    const h = hijosCatalogo.find((x) => x.id === hijoId);
    if (!h) return;
    setItems((prev) => [
      ...prev,
      {
        id: `${h.id}-${Date.now()}`,
        servicioHijoId: h.id,
        lineaNegocio: h.lineaNegocio,
        descripcion: h.nombre,
        unidad: h.unidad || 'equipo',
        cantidad: 1,
        precioBaseCOP: h.precioHijoCOP || 0,
        factorModalidadCOP: 0,
        factorViaticosCOP: 0,
        factorUrgenciaCOP: 0,
        precioUnitarioCOP: h.precioHijoCOP || 0,
        ivaItemPct: ivaPct,
        costoEstimadoCOP: h.costoBaseEstCOP || 0,
        codigoProductoSiigo: h.codigoProductoSiigo || '',
      },
    ]);
  };

  const handleSaveDraft = async () => {
    const cli = clientes.find((c) => c.id === clienteId);
    if (!cli && !selectedCot) return notify('err', 'Selecciona un cliente.');
    if (items.length === 0) return notify('err', 'Agrega al menos 1 ítem.');
    setBusy(true);
    try {
      const payload = {
        clienteId: cli?.id || selectedCot.clienteId,
        clienteNombre: cli?.razonSocial || selectedCot.clienteNombre,
        contacto: cli?.contactoPrincipal || selectedCot?.contacto || '',
        oportunidadId: oportunidadId || null,
        lineaPrincipal,
        items,
        descuentoPct,
        ivaPct,
        validezDias,
        condicionesPago,
        requierePagoPrevioEntrega,
        notas,
        hojaCosteo: {
          ...hojaCosteo,
          semaforoMargen: totales.semaforoMargen,
          costoDirectoExtraCOP: Number(costoDirectoManual || 0),
          gastoAsociadoManualCOP: Number(gastoAsociadoManual || 0),
        },
      };
      if (selectedCotId) {
        await updateCotizacionDraft(selectedCotId, payload, parametros);
        notify('ok', 'Borrador actualizado.');
      } else {
        const created = await createCotizacionBorrador({ payload, uid: user.id, params: parametros });
        setSelectedCotId(created.id);
        notify('ok', `Cotización ${created.consecutivo} creada.`);
      }
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const executeTransition = async (destino, motivo = 'Ajuste comercial') => {
    if (!selectedCot) return;
    setBusy(true);
    try {
      await transitionCotizacionRemote({
        cotizacion: { ...selectedCot, items, descuentoPct, ivaPct, hojaCosteo: { ...hojaCosteo, semaforoMargen: totales.semaforoMargen } },
        destino,
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        params: parametros,
        motivoAjuste: motivo,
      });
      notify('ok', `Cotización movida a ${destino}.`);
      setVersionModal({ open: false, motivo: 'Ajuste por negociación' });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptCreateOS = async () => {
    if (!selectedCot) return;
    const cli = clientes.find((c) => c.id === selectedCot.clienteId);
    setBusy(true);
    try {
      const res = await acceptCotizacionAndCreateOS({
        cotizacion: selectedCot,
        cliente: cli,
        uid: user.id,
        rol: user.rol,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        params: parametros,
      });
      notify('ok', `Cotización aceptada · ${res.consecutivoOS} creada.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const copyPublicLink = () => {
    if (!selectedCot?.tokenPublicoOferta) return;
    navigator.clipboard?.writeText(`${window.location.origin}/oferta/${selectedCot.tokenPublicoOferta}`);
    notify('ok', 'Enlace público copiado.');
  };

  const pulso = selectedCot ? evaluarPulsoComercial(selectedCot, []) : null;
  const semaforoActual = totales.semaforoMargen || 'verde';
  const semaforoTone = semaforoActual === 'verde' ? 'emerald' : semaforoActual === 'amarillo_sacrificio' ? 'amber' : 'rose';
  const totalEnviadas = (cotizaciones || []).filter((c) => c.estado === 'enviada').length;

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <ErpPageHeader
          icon={FileSpreadsheet}
          title={mode === 'list' ? 'Cotizador' : selectedCot ? `${selectedCot.consecutivo} v${selectedCot.versionActual}` : 'Nueva Cotización'}
          guideKey="cotizador"
          badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
          actions={mode === 'list' ? (
            <button onClick={startNewCotizacion} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Nueva Cotización
            </button>
          ) : (
            <>
              <button onClick={() => setMode('list')} className="btn-precision-secondary"><ArrowLeft className="w-3.5 h-3.5" /> Volver a lista</button>
              <button onClick={() => window.print()} className="btn-precision-secondary"><Printer className="w-3.5 h-3.5" /> Imprimir</button>
            </>
          )}
        />
      </div>

      {msg && (
        <div className={`print:hidden px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {mode === 'list' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <ErpStatCard label="Cotizaciones" value={cotizaciones.length} icon={Layers} tone="navy" />
            <ErpStatCard label="En Negociación / Enviadas" value={totalEnviadas} icon={Send} tone="orange" />
            <ErpStatCard label="Catálogo Disponible" value={hijosCatalogo.length} icon={Percent} tone="emerald" />
          </div>
          <ErpDataTable
            rows={cotizaciones}
            onRowClick={loadCotizacionIntoForm}
            emptyIcon={FileSpreadsheet}
            emptyTitle="Sin cotizaciones aún"
            emptyDescription="Crea tu primera oferta seleccionando un cliente y servicios del catálogo."
            emptyAction={<button onClick={startNewCotizacion} className="btn-precision-secondary">+ Nueva Cotización</button>}
            columns={[
              { key: 'consecutivo', label: 'Consecutivo', render: (c) => <span className="font-data font-bold text-[#234c74] dark:text-[#f7931b]">{c.consecutivo} v{c.versionActual}</span> },
              { key: 'clienteNombre', label: 'Cliente', render: (c) => <span className="font-semibold">{c.clienteNombre}</span> },
              { key: 'estado', label: 'Estado', render: (c) => <ErpStatusBadge status={c.estado} /> },
              { key: 'pulso', label: 'Seguimiento', render: (c) => { const p = evaluarPulsoComercial(c, []); return p ? <span className="text-[11px] font-medium text-[#f7931b]">{PULSO_LABELS[p.estadoPulso] || p.estadoPulso}</span> : '—'; } },
              { key: 'totalCOP', label: 'Total', align: 'right', render: (c) => `$${Number(c.totalCOP || 0).toLocaleString('es-CO')}` },
            ]}
          />
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ErpField label="Cliente">
                <select disabled={!isEditable} value={clienteId} onChange={(e) => setClienteId(e.target.value)} className="input-precision w-full disabled:opacity-60">
                  <option value="">Seleccionar cliente...</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
                </select>
              </ErpField>
              <ErpField label="Oportunidad">
                <select disabled={!isEditable} value={oportunidadId} onChange={(e) => setOportunidadId(e.target.value)} className="input-precision w-full disabled:opacity-60">
                  <option value="">Sin oportunidad</option>
                  {oportunidades.filter((o) => !clienteId || o.clienteId === clienteId).map((o) => (
                    <option key={o.id} value={o.id}>{o.clienteNombre}</option>
                  ))}
                </select>
              </ErpField>
              <ErpField label="Condiciones de Pago">
                <select disabled={!isEditable} value={condicionesPago} onChange={(e) => setCondicionesPago(e.target.value)} className="input-precision w-full disabled:opacity-60">
                  {Object.keys(PLAZO_MAP).map((k) => <option key={k} value={k}>{PLAZO_LABELS[k] || k}</option>)}
                </select>
              </ErpField>
            </div>

            <div className="print:hidden grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <ErpField label="Línea de negocio">
                <select disabled={!isEditable} value={lineaPrincipal} onChange={(e) => setLineaPrincipal(e.target.value)} className="input-precision w-full disabled:opacity-60">
                  <option value="calibracion">Calibración</option>
                  <option value="verificacion">Verificación</option>
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="asesoria">Asesoría / Consultoría</option>
                  <option value="capacitacion">Capacitación</option>
                  <option value="software">Software Metrología</option>
                </select>
              </ErpField>
              <ErpField label="Validez (días)">
                <input disabled={!isEditable} type="number" min="1" max="180" value={validezDias} onChange={(e) => setValidezDias(Math.max(1, Number(e.target.value) || 15))} className="input-precision w-full font-data disabled:opacity-60" />
              </ErpField>
              <ErpField label="Notas / Alcance">
                <input disabled={!isEditable} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Condiciones..." className="input-precision w-full disabled:opacity-60" />
              </ErpField>
              <label className="flex items-center gap-2 text-xs pb-2 cursor-pointer">
                <input disabled={!isEditable} type="checkbox" checked={requierePagoPrevioEntrega} onChange={(e) => setRequierePagoPrevioEntrega(e.target.checked)} />
                Candado contra pago
              </label>
            </div>

            {isEditable && (
              <div className="print:hidden grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <ErpField label="Agregar servicio del catálogo" className="sm:col-span-7">
                  <select onChange={(e) => { handleAddItemFromCatalog(e.target.value); e.target.value = ''; }} className="input-precision w-full">
                    <option value="">+ Seleccionar servicio...</option>
                    {hijosCatalogo.map((h) => <option key={h.id} value={h.id}>{h.nombre} (${Number(h.precioHijoCOP || 0).toLocaleString('es-CO')})</option>)}
                  </select>
                </ErpField>
                <ErpField label="Desc. %" className="sm:col-span-2">
                  <input type="number" min="0" max="100" value={descuentoPct} onChange={(e) => setDescuentoPct(Number(e.target.value))} className="input-precision w-full font-data" />
                </ErpField>
                <ErpField label="IVA" className="sm:col-span-3">
                  <select value={ivaPct} onChange={(e) => setIvaPct(Number(e.target.value))} className="input-precision w-full">
                    <option value={19}>IVA 19%</option>
                    <option value={0}>IVA 0%</option>
                  </select>
                </ErpField>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {items.map((it, idx) => (
                <div key={it.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-medium flex-1">{it.descripcion}</span>
                  <input disabled={!isEditable} type="number" min="1" value={it.cantidad} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, cantidad: Math.max(1, Number(e.target.value) || 1) } : x))} className="input-precision w-16 text-center font-data disabled:opacity-60" />
                  <input disabled={!isEditable} type="number" min="0" value={it.precioUnitarioCOP} onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); setItems(items.map((x, i) => i === idx ? { ...x, precioUnitarioCOP: v, precioBaseCOP: v } : x)); }} className="input-precision w-28 text-right font-data disabled:opacity-60" />
                  {isEditable && <button onClick={() => setItems(items.filter((_, i) => i !== idx))} className="print:hidden text-rose-500 p-1.5 hover:bg-rose-500/10 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              ))}
              {items.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Selecciona servicios arriba para armar la oferta.</p>}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-4">
            <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Resumen de Oferta</span>
                {selectedCot && <ErpStatusBadge status={selectedCot.estado} />}
              </div>
              <div className="space-y-1.5 text-xs font-data">
                <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>${totales.subtotalCOP.toLocaleString('es-CO')}</span></div>
                <div className="flex justify-between text-slate-500"><span>Descuento</span><span>-${totales.valorDescuentoCOP.toLocaleString('es-CO')}</span></div>
                <div className="flex justify-between text-slate-500"><span>IVA ({ivaPct}%)</span><span>${totales.ivaCOP.toLocaleString('es-CO')}</span></div>
                <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Total</span><span>${totales.totalCOP.toLocaleString('es-CO')}</span>
                </div>
              </div>
              <div className="print:hidden space-y-3">
                <ErpStatCard label="Margen Estimado" value={`${totales.margenEstimadoPct}%`} icon={DollarSign} tone={semaforoTone} />

              <button type="button" onClick={() => setShowCosteo((v) => !v)} className="w-full flex items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 pt-1">
                <span>Costeo interno & margen</span>
                {showCosteo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {showCosteo && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <ErpField label="Costo directo extra"><input disabled={!isEditable} type="number" min="0" value={costoDirectoManual} onChange={(e) => setCostoDirectoManual(Number(e.target.value))} className="input-precision w-full font-data disabled:opacity-60" /></ErpField>
                  <ErpField label="Gastos asociados"><input disabled={!isEditable} type="number" min="0" value={gastoAsociadoManual} onChange={(e) => setGastoAsociadoManual(Number(e.target.value))} className="input-precision w-full font-data disabled:opacity-60" /></ErpField>
                  <ErpField label="Colchón %"><input disabled={!isEditable} type="number" min="0" max="50" value={colchonPct} onChange={(e) => setColchonPct(Number(e.target.value))} className="input-precision w-full font-data disabled:opacity-60" /></ErpField>
                  <label className="flex items-center gap-2 text-xs"><input disabled={!isEditable} type="checkbox" checked={modoMacro} onChange={(e) => setModoMacro(e.target.checked)} /> Negociación Macro</label>
                  {modoMacro && <input disabled={!isEditable} value={motivoMacro} onChange={(e) => setMotivoMacro(e.target.value)} placeholder="Motivo *" className="input-precision w-full disabled:opacity-60" />}
                  {semaforoActual === 'rojo_bloqueado' && <input disabled={!isEditable} value={justificacionRojo} onChange={(e) => setJustificacionRojo(e.target.value)} placeholder="Justificación margen bajo *" className="input-precision w-full border-rose-300 disabled:opacity-60" />}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                {(!selectedCot || selectedCot.estado === 'borrador') && (
                  <button onClick={handleSaveDraft} disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold">Guardar Borrador</button>
                )}
                {selectedCot?.estado === 'borrador' && user?.rol === 'mjm_admin' && !isSuplenteGerenteActivo && (
                  <button onClick={() => executeTransition('pendiente_aprobacion')} disabled={busy} className="w-full h-9 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                    Solicitar Aprobación Gerencia
                  </button>
                )}
                {selectedCot && ['borrador', 'pendiente_aprobacion'].includes(selectedCot.estado) && (
                  <button onClick={() => executeTransition('enviada')} disabled={busy} className="w-full h-9 rounded-lg bg-[#f7931b] hover:bg-orange-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5"><Send className="w-3.5 h-3.5" /> Enviar Oferta</button>
                )}
                {selectedCot?.estado === 'enviada' && (
                  <>
                    <button onClick={handleAcceptCreateOS} disabled={busy} className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> Aceptar y Crear OS</button>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={copyPublicLink} className="btn-precision-secondary"><Copy className="w-3.5 h-3.5" /> Enlace</button>
                      <button onClick={() => setVersionModal({ open: true, motivo: 'Ajuste por negociación' })} disabled={busy} className="btn-precision-secondary"><RefreshCw className="w-3.5 h-3.5" /> Nueva Versión</button>
                    </div>
                    {selectedCot.aceptacionDocumentoUrl && (
                      <a href={selectedCot.aceptacionDocumentoUrl} target="_blank" rel="noreferrer" className="text-[11px] text-center font-semibold underline text-[#234c74] dark:text-[#f7931b]">
                        Ver OC cargada ({selectedCot.aceptacionOrdenCompraNum || 'Adjunto'})
                      </a>
                    )}
                  </>
                )}
              </div>
              {pulso && <p className="text-[11px] text-center text-[#f7931b] font-medium">Seguimiento: {PULSO_LABELS[pulso.estadoPulso] || pulso.estadoPulso} ({pulso.diasRestantesValidez}d)</p>}
              {selectedCot?.historialVersiones?.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] space-y-1 text-slate-500 font-data">
                  {selectedCot.historialVersiones.map((v) => {
                    const d = calcularDeltasVersionesCotizacion(v, { totalCOP: selectedCot.totalCOP, margenEstimadoPct: selectedCot.margenEstimadoPct });
                    return <div key={v.version}>v{v.version}: ${Number(v.totalCOP || 0).toLocaleString('es-CO')} ({d.deltaTotalPct}%)</div>;
                  })}
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ErpActionModal
        open={versionModal.open}
        title="Crear Nueva Versión"
        subtitle={selectedCot ? `${selectedCot.consecutivo} v${selectedCot.versionActual}` : ''}
        confirmLabel="Crear Versión"
        busy={busy}
        onClose={() => setVersionModal({ open: false, motivo: 'Ajuste por negociación' })}
        onConfirm={() => executeTransition('borrador', versionModal.motivo.trim() || 'Ajuste por negociación')}
      >
        <ErpField label="Motivo" required>
          <input value={versionModal.motivo} onChange={(e) => setVersionModal((p) => ({ ...p, motivo: e.target.value }))} className="input-precision w-full" />
        </ErpField>
      </ErpActionModal>
    </div>
  );
}
