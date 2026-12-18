import React, { useMemo, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { transitionOrdenServicioRemote, updateOsFields } from '../../../services/erpService';

export default function ErpLiberacion() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, equiposOs, patronesMjm } = useErpBootstrap();
  const [selectedPatrones, setSelectedPatrones] = useState({});
  const [firmaTexto, setFirmaTexto] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const pendientes = useMemo(
    () => (ordenes || []).filter((o) => o.estado === '4_pendiente_liberacion'),
    [ordenes]
  );
  const liberadas = useMemo(
    () => (ordenes || []).filter((o) => ['5_liberada', '6_entregada_cerrada'].includes(o.estado)),
    [ordenes]
  );

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const togglePatron = (osId, patronId) => {
    setSelectedPatrones((prev) => {
      const cur = prev[osId] || [];
      return {
        ...prev,
        [osId]: cur.includes(patronId) ? cur.filter((x) => x !== patronId) : [...cur, patronId],
      };
    });
  };

  const handleLiberar = async (os) => {
    const patronesIds = selectedPatrones[os.id] ?? os.patronesMjmIds ?? [];
    setBusy(true);
    try {
      const eqs = (equiposOs || []).filter((e) => e.osId === os.id);
      await transitionOrdenServicioRemote({
        os: { ...os, patronesMjmIds: patronesIds },
        destino: '5_liberada',
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        contexto: {
          equipos: eqs,
          patrones: patronesMjm,
          firmaCanvasDataUrl: firmaTexto || `FIRMA_${user.nombre}_${Date.now()}`,
        },
      });
      notify('ok', `${os.consecutivoOS} liberada y sellada con firma SHA-256.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReabrirEx04 = async (os) => {
    if (!window.confirm(`¿Reabrir ${os.consecutivoOS} por reclamación EX-04? Reiniciará liberación y entrega.`)) return;
    setBusy(true);
    try {
      await transitionOrdenServicioRemote({
        os,
        destino: '3_en_ejecucion',
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
      });
      notify('ok', `${os.consecutivoOS} reabierta por EX-04.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M5 · Liberación Técnica & Puente Fase 1</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />
            </div>
            <p className="text-xs text-slate-500">Validación de patrones propios vigentes, firma SHA-256 y sincronización automática a Shadow Tenants.</p>
          </div>
        </div>
        <input value={firmaTexto} onChange={(e) => setFirmaTexto(e.target.value)} placeholder="Firma / Rúbrica del Director Técnico" className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent w-64" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-extrabold">Pendientes de Liberación ({pendientes.length})</h2>
        {pendientes.map((os) => {
          const sel = selectedPatrones[os.id] ?? os.patronesMjmIds ?? [];
          return (
            <div key={os.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-extrabold text-[#234c74] dark:text-[#f7931b] mr-2">{os.consecutivoOS}</span>
                  <span className="font-bold">{os.clienteNombre}</span> · {os.lineaNegocio}
                </div>
                <div className="flex gap-2">
                  {os.pendienteLegalizacionOC && (
                    <button onClick={() => updateOsFields(os.id, { pendienteLegalizacionOC: false })} className="px-3 py-1.5 rounded-lg border font-bold">
                      Marcar OC Legalizada
                    </button>
                  )}
                  <button onClick={() => handleLiberar(os)} disabled={busy} className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white font-bold">
                    Firmar y Liberar OS
                  </button>
                </div>
              </div>
              {['calibracion', 'verificacion'].includes(os.lineaNegocio) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="font-bold text-slate-500">Patrones propios:</span>
                  {patronesMjm.map((p) => (
                    <label key={p.id} className="flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer">
                      <input type="checkbox" checked={sel.includes(p.id)} onChange={() => togglePatron(os.id, p.id)} />
                      <span>{p.nombre || p.codigo || p.id} ({p.estado || 'Vigente'})</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {pendientes.length === 0 && <p className="text-xs text-slate-500">No hay órdenes pendientes de liberación.</p>}
      </div>

      <div className="space-y-2 pt-2">
        <h2 className="text-sm font-extrabold">Liberadas / Cerradas (Reapertura EX-04)</h2>
        {liberadas.map((os) => (
          <div key={os.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3 text-xs flex items-center justify-between">
            <span><b>{os.consecutivoOS}</b> · {os.clienteNombre} · {os.estado} · Reprocesos: {os.reprocesosCount || 0}</span>
            <button onClick={() => handleReabrirEx04(os)} disabled={busy} className="px-3 py-1 rounded-lg bg-rose-500/10 text-rose-600 font-bold flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Reabrir EX-04
            </button>
          </div>
        ))}
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.liberacion} />
    </div>
  );
}
