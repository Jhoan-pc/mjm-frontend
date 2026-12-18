import React, { useState } from 'react';
import { Receipt, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { aprobarGastoCampo, createGastoCampo } from '../../../services/erpService';

export default function ErpGastosCampo() {
  const { user, isSuperAdmin } = useAuthStore();
  const { gastosCampo, ordenes } = useErpBootstrap();
  const [form, setForm] = useState({ categoria: 'viaticos', descripcion: '', montoCOP: 0, medioPago: 'efectivo', tipoSoporte: 'factura_electronica', osId: '', nitProveedor: '', fechaGasto: new Date().toISOString().slice(0, 10) });
  const [soporteFile, setSoporteFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const puedeAprobar = isSuperAdmin || ['mjm_gerente', 'mjm_admin', 'mjm_contadora'].includes(user?.rol);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const os = ordenes.find((o) => o.id === form.osId);
      await createGastoCampo({ ...form, consecutivoOS: os?.consecutivoOS || '' }, user.id, soporteFile);
      setForm({ ...form, descripcion: '', montoCOP: 0 });
      setSoporteFile(null);
      setMsg({ type: 'ok', text: 'Gasto de campo registrado.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (g) => {
    setBusy(true);
    try {
      await aprobarGastoCampo(g, user.id);
      setMsg({ type: 'ok', text: 'Gasto aprobado e imputado al Margen Real.' });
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
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M7.3 · Gastos de Campo & Viáticos</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />
            </div>
            <p className="text-xs text-slate-500">Soporte fotográfico obligatorio e imputación directa sin doble conteo a la OS.</p>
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
        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
          <h2 className="text-sm font-extrabold">Registrar Gasto</h2>
          <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent">
            {['viaticos', 'peajes', 'hospedaje', 'alimentacion', 'transporte_equipo', 'insumos_urgentes'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select value={form.medioPago} onChange={(e) => setForm({ ...form, medioPago: e.target.value })} className="px-3 py-2 text-xs rounded-xl border bg-transparent">
              {['efectivo', 'transferencia', 'tarjeta_corporativa'].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={form.tipoSoporte} onChange={(e) => setForm({ ...form, tipoSoporte: e.target.value })} className="px-3 py-2 text-xs rounded-xl border bg-transparent">
              {['factura_electronica', 'cuenta_cobro', 'recibo_caja', 'tiquete_pos'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Descripción del gasto *" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
          <input type="number" min="1" value={form.montoCOP} onChange={(e) => setForm({ ...form, montoCOP: Number(e.target.value) })} placeholder="Monto COP *" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
          <select value={form.osId} onChange={(e) => setForm({ ...form, osId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent">
            <option value="">OS asociada (opcional)</option>
            {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
          </select>
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setSoporteFile(e.target.files?.[0] || null)} className="text-xs" required />
          <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Enviar Gasto</button>
        </form>

        <div className="lg:col-span-2 space-y-2">
          {gastosCampo.map((g) => (
            <div key={g.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold">{g.descripcion}</span> ({g.categoria}) · ${Number(g.montoCOP || 0).toLocaleString('es-CO')} · {g.consecutivoOS || 'General'} · <b>{g.estado}</b>
              </div>
              {puedeAprobar && g.estado === 'registrado' && (
                <button onClick={() => handleApprove(g)} disabled={busy} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                  Aprobar
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.gastos} />
    </div>
  );
}
