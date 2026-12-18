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
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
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

const PLAZO_MAP = {
  anticipado: 0,
  contado: 0,
  contra_entrega: 0,
  credito_30: 30,
  credito_60: 60,
  hitos: 30,
};

export default function ErpCotizador() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { clientes, oportunidades, catalogo, cotizaciones, parametros } = useErpBootstrap();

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

  // Capa 1 Costeo Pre-Oferta
  const [costoDirectoManual, setCostoDirectoManual] = useState(0);
  const [gastoAsociadoManual, setGastoAsociadoManual] = useState(0);
  const [colchonPct, setColchonPct] = useState(0);
  const [modoMacro, setModoMacro] = useState(false);
  const [motivoMacro, setMotivoMacro] = useState('');
  const [justificacionRojo, setJustificacionRojo] = useState('');

  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const selectedCot = useMemo(
    () => (cotizaciones || []).find((c) => c.id === selectedCotId) || null,
    [cotizaciones, selectedCotId]
  );

  const hijosCatalogo = useMemo(
    () => (catalogo || []).filter((c) => c.tipo === 'hijo'),
    [catalogo]
  );

  const basePrevia = useMemo(() => {
    const sub = items.reduce((acc, it) => acc + Math.max(0, Number(it.cantidad) || 0) * Math.max(0, Number(it.precioUnitarioCOP) || 0), 0);
    return Math.max(0, sub - Math.round(sub * (Number(descuentoPct) || 0) / 100));
  }, [items, descuentoPct]);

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
    () => calcularTotalesCotizacion({ items, descuentoPct, ivaPct, hojaCosteo }),
    [items, descuentoPct, ivaPct, hojaCosteo]
  );

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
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
    setModoMacro(Boolean(c.hojaCosteo?.modoNegociacionMacro));
    setMotivoMacro(c.hojaCosteo?.motivoNegociacionMacro || '');
    setJustificacionRojo(c.hojaCosteo?.justificacionSacrificioMargen || '');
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
        hojaCosteo,
      };
      if (selectedCotId) {
        await updateCotizacionDraft(selectedCotId, payload);
        notify('ok', 'Borrador actualizado.');
      } else {
        const created = await createCotizacionBorrador({ payload, uid: user.id });
        setSelectedCotId(created.id);
        notify('ok', `Cotización ${created.consecutivo} creada en borrador.`);
      }
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (destino) => {
    if (!selectedCot) return;
    let motivo = 'Ajuste comercial';
    if (selectedCot.estado === 'enviada' && destino === 'borrador') {
      motivo = window.prompt('Motivo de la nueva versión:', 'Ajuste por negociación') || 'Ajuste por negociación';
    }
    setBusy(true);
    try {
      await transitionCotizacionRemote({
        cotizacion: { ...selectedCot, items, descuentoPct, ivaPct, hojaCosteo },
        destino,
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        params: parametros,
        motivoAjuste: motivo,
      });
      notify('ok', `Cotización movida a ${destino}.`);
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
      notify('ok', `Cotización aceptada y creada ${res.consecutivoOS}.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const copyPublicLink = () => {
    if (!selectedCot?.tokenPublicoOferta) return;
    const url = `${window.location.origin}/oferta/${selectedCot.tokenPublicoOferta}`;
    navigator.clipboard?.writeText(url);
    notify('ok', 'Enlace público copiado al portapapeles.');
  };

  const pulso = selectedCot ? evaluarPulsoComercial(selectedCot, []) : null;
  const semaforoClass =
    hojaCosteo.semaforoMargen === 'verde'
      ? 'bg-emerald-500/10 text-emerald-600'
      : hojaCosteo.semaforoMargen === 'amarillo_sacrificio'
        ? 'bg-amber-500/10 text-amber-600'
        : 'bg-rose-500/10 text-rose-600';

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M2 · Costeo Pre-Oferta & Cotizador Versionado</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />
            </div>
            <p className="text-xs text-slate-500">Capa 1 interna invisible al cliente · Capa 2 comercial imprimible y enlace /oferta/:token.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setSelectedCotId(null); setItems([]); }} className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Nueva
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Imprimir Oferta
          </button>
        </div>
      </div>

      {msg && (
        <div className={`print:hidden px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Lista lateral de cotizaciones (oculta en impresión) */}
        <div className="print:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 h-fit">
          <h2 className="text-sm font-extrabold">Cotizaciones ({cotizaciones.length})</h2>
          {cotizaciones.map((c) => {
            const p = evaluarPulsoComercial(c, []);
            return (
              <button
                key={c.id}
                onClick={() => loadCotizacionIntoForm(c)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition-colors ${selectedCotId === c.id ? 'border-[#234c74] bg-[#234c74]/5' : 'border-slate-200 dark:border-slate-800'}`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>{c.consecutivo} v{c.versionActual}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800">{c.estado}</span>
                </div>
                <p className="text-slate-500 truncate">{c.clienteNombre} · ${Number(c.totalCOP || 0).toLocaleString('es-CO')}</p>
                {p && <span className="text-[10px] font-bold text-[#f7931b]">Pulso: {p.estadoPulso}</span>}
              </button>
            );
          })}
        </div>

        {/* Editor Capa 1 + Capa 2 */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                <option value="">Cliente ERP...</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
              </select>
              <select value={oportunidadId} onChange={(e) => setOportunidadId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                <option value="">Sin oportunidad vinculada</option>
                {oportunidades.filter((o) => !clienteId || o.clienteId === clienteId).map((o) => (
                  <option key={o.id} value={o.id}>{o.clienteNombre} ({o.estado})</option>
                ))}
              </select>
              <select value={condicionesPago} onChange={(e) => setCondicionesPago(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                {Object.keys(PLAZO_MAP).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              {condicionesPago === 'hitos' && (
                <input
                  type="number"
                  min="0"
                  value={plazoHitosManual}
                  onChange={(e) => setPlazoHitosManual(Number(e.target.value))}
                  placeholder="Plazo promedio hitos (días)"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              )}
            </div>

            <div className="print:hidden flex flex-wrap gap-2 items-center">
              <select onChange={(e) => { handleAddItemFromCatalog(e.target.value); e.target.value = ''; }} className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                <option value="">+ Agregar ítem desde Catálogo Hijo...</option>
                {hijosCatalogo.map((h) => (
                  <option key={h.id} value={h.id}>{h.nombre} (${Number(h.precioHijoCOP || 0).toLocaleString('es-CO')})</option>
                ))}
              </select>
              <input type="number" min="0" max="100" value={descuentoPct} onChange={(e) => setDescuentoPct(Number(e.target.value))} className="w-24 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" placeholder="Desc %" />
              <select value={ivaPct} onChange={(e) => setIvaPct(Number(e.target.value))} className="w-24 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                <option value={19}>IVA 19%</option>
                <option value={0}>IVA 0%</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {items.map((it, idx) => (
                <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-bold flex-1">{it.descripcion}</span>
                  <input type="number" min="1" value={it.cantidad} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, cantidad: Number(e.target.value) } : x))} className="w-16 px-2 py-1 rounded border bg-transparent text-center" />
                  <input type="number" min="0" value={it.precioUnitarioCOP} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, precioUnitarioCOP: Number(e.target.value) } : x))} className="w-28 px-2 py-1 rounded border bg-transparent text-right" />
                  <button onClick={() => setItems(items.filter((_, i) => i !== idx))} className="print:hidden text-rose-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between text-xs font-bold">
              <span>Subtotal: ${totales.subtotalCOP.toLocaleString('es-CO')} · Desc: ${totales.valorDescuentoCOP.toLocaleString('es-CO')} · IVA: ${totales.ivaCOP.toLocaleString('es-CO')}</span>
              <span className="text-sm text-[#234c74] dark:text-[#f7931b]">Total: ${totales.totalCOP.toLocaleString('es-CO')}</span>
            </div>
          </div>

          {/* CAPA 1 INTERNA — OCULTA AL IMPRIMIR */}
          <div className="print:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">Capa 1 · Hoja de Costeo Pre-Oferta (Solo Interno)</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${semaforoClass}`}>
                {hojaCosteo.semaforoMargen} ({totales.margenEstimadoPct}%)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input type="number" min="0" value={costoDirectoManual} onChange={(e) => setCostoDirectoManual(Number(e.target.value))} placeholder="Costo directo extra COP" className="px-3 py-2 rounded-xl border bg-transparent" />
              <input type="number" min="0" value={gastoAsociadoManual} onChange={(e) => setGastoAsociadoManual(Number(e.target.value))} placeholder="Gastos asociados COP" className="px-3 py-2 rounded-xl border bg-transparent" />
              <input type="number" min="0" max="50" value={colchonPct} onChange={(e) => setColchonPct(Number(e.target.value))} placeholder="Colchón %" className="px-3 py-2 rounded-xl border bg-transparent" />
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap gap-4">
              <span>Costo Total: ${hojaCosteo.costoTotalPresupuestadoCOP.toLocaleString('es-CO')}</span>
              <span>Financiamiento Plazo: ${hojaCosteo.costoFinancieroPlazoCOP.toLocaleString('es-CO')}</span>
              <span>Precio Sugerido Objetivo: {hojaCosteo.precioSugeridoObjetivoCOP ? `$${hojaCosteo.precioSugeridoObjetivoCOP.toLocaleString('es-CO')}` : hojaCosteo.error}</span>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={modoMacro} onChange={(e) => setModoMacro(e.target.checked)} />
              Modo Negociación Macro (piso flexibilizado, requiere Gerencia)
            </label>
            {modoMacro && <input value={motivoMacro} onChange={(e) => setMotivoMacro(e.target.value)} placeholder="Motivo negociación macro *" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />}
            {hojaCosteo.semaforoMargen === 'rojo_bloqueado' && (
              <input value={justificacionRojo} onChange={(e) => setJustificacionRojo(e.target.value)} placeholder="Justificación sacrificio de margen (obligatoria en rojo) *" className="w-full px-3 py-2 text-xs rounded-xl border border-rose-300 bg-transparent" />
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {(!selectedCot || selectedCot.estado === 'borrador') && (
                <button onClick={handleSaveDraft} disabled={busy} className="px-4 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">
                  Guardar Borrador
                </button>
              )}
              {selectedCot && ['borrador', 'pendiente_aprobacion'].includes(selectedCot.estado) && (
                <button onClick={() => handleTransition('enviada')} disabled={busy} className="px-4 py-2 rounded-xl bg-[#f7931b] text-white text-xs font-bold flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" /> Enviar Oferta
                </button>
              )}
              {selectedCot?.estado === 'enviada' && (
                <>
                  <button onClick={copyPublicLink} className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1">
                    <Copy className="w-3.5 h-3.5" /> Copiar /oferta
                  </button>
                  <button onClick={() => handleTransition('borrador')} disabled={busy} className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1">
                    <RefreshCw className="w-3.5 h-3.5" /> Nueva Versión
                  </button>
                  <button onClick={handleAcceptCreateOS} disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Aceptar y Crear OS
                  </button>
                </>
              )}
              {pulso && <span className="ml-auto text-xs font-bold text-[#f7931b] self-center">Pulso: {pulso.estadoPulso} ({pulso.diasRestantesValidez}d)</span>}
            </div>

            {selectedCot?.historialVersiones?.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] space-y-1">
                <p className="font-bold">Historial de Versiones:</p>
                {selectedCot.historialVersiones.map((v) => {
                  const d = calcularDeltasVersionesCotizacion(v, { totalCOP: selectedCot.totalCOP, margenEstimadoPct: selectedCot.margenEstimadoPct });
                  return (
                    <div key={v.version} className="text-slate-500">
                      v{v.version}: ${Number(v.totalCOP || 0).toLocaleString('es-CO')} ({v.motivoAjuste}) · Delta vs actual: {d.deltaTotalPct}%
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="print:hidden">
        <ModuleProcessGuide guide={ERP_MODULE_GUIDES.cotizador} />
      </div>
    </div>
  );
}
