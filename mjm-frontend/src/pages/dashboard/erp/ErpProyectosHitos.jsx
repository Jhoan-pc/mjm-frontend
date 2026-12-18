import React, { useState } from 'react';
import { FolderKanban, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { saveHitoProyecto, updateHitoEstado, uploadErpFile } from '../../../services/erpService';

export default function ErpProyectosHitos() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, hitosOs } = useErpBootstrap();
  const [form, setForm] = useState({ osId: '', titulo: '', porcentajeCobro: 30, montoHitoCOP: 0, fechaCompromiso: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const esDir = isSuperAdmin || user?.rol === 'mjm_gerente' || (user?.rol === 'mjm_admin' && isSuplenteGerenteActivo);
  const osProyectos = (ordenes || []).filter((o) => !o.requiereIngresoEquipo);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.osId) return;
    setBusy(true);
    try {
      await saveHitoProyecto(form);
      setForm({ ...form, titulo: '', montoHitoCOP: 0 });
      setMsg({ type: 'ok', text: 'Hito de proyecto registrado.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleProgress = async (h, targetEstado, file) => {
    setBusy(true);
    try {
      let evidenciaUrl = h.evidenciaUrl || null;
      if (file) {
        const up = await uploadErpFile('evidencias', h.osId, file);
        evidenciaUrl = up.url;
      }
      await updateHitoEstado(h.id, { estado: targetEstado, evidenciaUrl });
      setMsg({ type: 'ok', text: `Hito "${h.titulo}" actualizado a ${targetEstado}.` });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M6 · Proyectos por Hitos & Entregables</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />
            </div>
            <p className="text-xs text-slate-500">Hitos de asesoría, capacitación, planes de aseguramiento y software SaaS.</p>
          </div>
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
          <h2 className="text-sm font-extrabold">Nuevo Hito</h2>
          <select value={form.osId} onChange={(e) => setForm({ ...form, osId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required>
            <option value="">Seleccionar OS sin ingreso...</option>
            {osProyectos.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
          </select>
          <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Nombre del hito" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min="1" max="100" value={form.porcentajeCobro} onChange={(e) => setForm({ ...form, porcentajeCobro: Number(e.target.value) })} placeholder="% cobro" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
            <input type="number" min="0" value={form.montoHitoCOP} onChange={(e) => setForm({ ...form, montoHitoCOP: Number(e.target.value) })} placeholder="Monto COP" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
          </div>
          <input type="date" value={form.fechaCompromiso} onChange={(e) => setForm({ ...form, fechaCompromiso: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
          <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Crear Hito</button>
        </form>

        <div className="lg:col-span-2 space-y-2">
          {hitosOs.map((h) => (
            <div key={h.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold">{h.titulo}</span> · {h.porcentajeCobro}% · ${Number(h.montoHitoCOP || 0).toLocaleString('es-CO')} · Estado: <b>{h.estado}</b>
              </div>
              <div className="flex flex-wrap gap-2">
                {h.estado === 'pendiente' && (
                  <label className="px-3 py-1 rounded-lg border font-bold cursor-pointer">
                    Subir Evidencia (En Curso)
                    <input type="file" onChange={(e) => handleProgress(h, 'en_curso', e.target.files?.[0])} className="hidden" />
                  </label>
                )}
                {esDir && h.estado !== 'aprobado_cliente' && (
                  <button onClick={() => handleProgress(h, 'aprobado_cliente', null)} disabled={busy} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                    Aprobar Cliente
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.proyectos} />
    </div>
  );
}
