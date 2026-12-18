import React, { useMemo, useState } from 'react';
import { BellRing, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { evaluarWatchdogOperativo } from '../../../utils/erpCore';
import { saveErpParametros, transitionCotizacionRemote } from '../../../services/erpService';

export default function ErpBuzonGerencia() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { parametros, ordenes, excepciones, cotizaciones, inventarioLab, proveedores, remisiones } = useErpBootstrap();
  const [busy, setBusy] = useState(false);
  const [suplenteUid, setSuplenteUid] = useState(parametros?.gerenteSuplenteUid || '');
  const [suplenciaHasta, setSuplenciaHasta] = useState('');
  const [modoAusencia, setModoAusencia] = useState(Boolean(parametros?.modoAusenciaGerente));
  const [msg, setMsg] = useState(null);

  const esGerenteReal = isSuperAdmin || user?.rol === 'mjm_gerente';

  const alertas = useMemo(
    () =>
      evaluarWatchdogOperativo(
        { ordenes, excepciones, inventarioLab, proveedores, remisiones },
        parametros
      ),
    [ordenes, excepciones, inventarioLab, proveedores, remisiones, parametros]
  );

  const cotizacionesPendientes = useMemo(
    () =>
      (cotizaciones || []).filter(
        (c) =>
          c.estado === 'pendiente_aprobacion' ||
          (c.estado === 'borrador' && ['amarillo_sacrificio', 'rojo_bloqueado'].includes(c.hojaCosteo?.semaforoMargen)) ||
          (c.estado === 'enviada' && Boolean(c.aceptacionDocumentoUrl))
      ),
    [cotizaciones]
  );

  const handleSaveAusencia = async (e) => {
    e.preventDefault();
    if (!esGerenteReal) return;
    setBusy(true);
    try {
      const hastaMs = suplenciaHasta ? Date.parse(suplenciaHasta) : null;
      await saveErpParametros({
        modoAusenciaGerente: modoAusencia,
        gerenteSuplenteUid: modoAusencia && suplenteUid.trim() ? suplenteUid.trim() : null,
        suplenciaHastaEpochMs: modoAusencia && Number.isFinite(hastaMs) ? hastaMs : null,
      });
      setMsg('Configuración de ausencia y suplencia actualizada.');
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAprobarYEnviar = async (cot) => {
    setBusy(true);
    try {
      await transitionCotizacionRemote({
        cotizacion: cot,
        destino: 'enviada',
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        params: parametros,
      });
      setMsg(`Cotización ${cot.consecutivo} aprobada y marcada como enviada.`);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">M0 · Buzón Único de Gerencia</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />
            </div>
            <p className="text-xs text-slate-500">Alertas determinísticas del Watchdog, aprobaciones de margen y control de suplencia.</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#f7931b]/15 text-[#f7931b]">
          {alertas.length} alertas activas
        </span>
      </div>

      {msg && <div className="px-4 py-2.5 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] text-xs font-bold">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-[#f7931b]" /> Alertas del Watchdog</h2>
            {alertas.map((a, idx) => (
              <div key={`${a.codigo}-${idx}`} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold mr-2 ${a.severidad === 'alta' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600'}`}>
                    {a.severidad.toUpperCase()}
                  </span>
                  <span className="font-bold">{a.codigo}:</span> {a.mensaje}
                </div>
                <Link to="/dashboard/erp/ordenes" className="text-[#234c74] dark:text-[#f7931b] font-bold shrink-0">Ver</Link>
              </div>
            ))}
            {alertas.length === 0 && <p className="text-xs text-slate-500">Sin alertas operativas activas.</p>}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Cotizaciones Pendientes de Aprobación</h2>
            {cotizacionesPendientes.map((c) => (
              <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold">{c.consecutivo} (v{c.versionActual})</span> · {c.clienteNombre} · Total: ${Number(c.totalCOP || 0).toLocaleString('es-CO')} · Semáforo: <span className="font-bold">{c.hojaCosteo?.semaforoMargen || 'sin costeo'}</span>
                </div>
                <button onClick={() => handleAprobarYEnviar(c)} disabled={busy} className="px-3 py-1 rounded-lg bg-[#234c74] text-white font-bold">
                  Aprobar y Enviar
                </button>
              </div>
            ))}
            {cotizacionesPendientes.length === 0 && <p className="text-xs text-slate-500">Sin cotizaciones pendientes.</p>}
          </div>
        </div>

        <form onSubmit={handleSaveAusencia} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
          <h2 className="text-sm font-extrabold flex items-center gap-2"><Clock className="w-4 h-4 text-[#234c74]" /> Modo Ausencia & Suplencia</h2>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={modoAusencia} onChange={(e) => setModoAusencia(e.target.checked)} disabled={!esGerenteReal} />
            Activar Modo Ausencia de Gerencia
          </label>
          <input value={suplenteUid} onChange={(e) => setSuplenteUid(e.target.value)} placeholder="UID del mjm_admin suplente" disabled={!esGerenteReal} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
          <input type="datetime-local" value={suplenciaHasta} onChange={(e) => setSuplenciaHasta(e.target.value)} disabled={!esGerenteReal} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
          {esGerenteReal ? (
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Guardar Suplencia</button>
          ) : (
            <p className="text-[11px] text-slate-400">Solo Gerencia o SuperAdmin puede designar suplencia.</p>
          )}
        </form>
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.gerencia} />
    </div>
  );
}
