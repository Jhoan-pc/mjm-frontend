import React, { useState } from 'react';
import { FolderKanban, CheckCircle2, AlertTriangle, Plus, Upload } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import {
  ErpDataTable,
  ErpDrawer,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { saveHitoProyecto, updateHitoEstado, uploadErpFile } from '../../../services/erpService';

export default function ErpProyectosHitos() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, hitosOs } = useErpBootstrap();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({ osId: '', titulo: '', porcentajeCobro: 30, montoHitoCOP: 0, fechaCompromiso: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const esDir = isSuperAdmin || user?.rol === 'mjm_gerente' || (user?.rol === 'mjm_admin' && isSuplenteGerenteActivo);
  const canCreateHito = isSuperAdmin || ['mjm_gerente', 'mjm_admin'].includes(user?.rol);
  const osProyectos = (ordenes || []).filter((o) => !o.requiereIngresoEquipo && o.estado !== 'cancelada');

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.osId) return;
    const os = ordenes.find((o) => o.id === form.osId);
    setBusy(true);
    try {
      await saveHitoProyecto({ ...form, clienteId: os?.clienteId || '', consecutivoOS: os?.consecutivoOS || '' });
      setForm({ ...form, titulo: '', montoHitoCOP: 0 });
      setDrawerOpen(false);
      setMsg({ type: 'ok', text: 'Hito de proyecto registrado.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleProgress = async (h, targetEstado, file) => {
    if (targetEstado === 'en_curso' && !file) return;
    setBusy(true);
    try {
      let evidenciaUrl = h.evidenciaUrl || null;
      if (file) {
        const up = await uploadErpFile('evidencias', h.osId, file);
        evidenciaUrl = up.url;
      }
      await updateHitoEstado(h.id, { estado: targetEstado, evidenciaUrl });
      setMsg({ type: 'ok', text: `Hito "${h.titulo}" actualizado.` });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const aprobados = (hitosOs || []).filter((h) => h.estado === 'aprobado_cliente').length;

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={FolderKanban}
        title="Proyectos & Hitos"
        guideKey="proyectos"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />}
        actions={canCreateHito ? (
          <button onClick={() => setDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Nuevo Hito
          </button>
        ) : null}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Hitos Registrados" value={hitosOs.length} icon={FolderKanban} tone="navy" />
        <ErpStatCard label="Aprobados por Cliente" value={aprobados} icon={CheckCircle2} tone="emerald" />
        <ErpStatCard label="Órdenes de Proyecto" value={osProyectos.length} icon={FolderKanban} tone="orange" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <ErpDataTable
        rows={hitosOs}
        emptyIcon={FolderKanban}
        emptyTitle="Sin hitos configurados"
        emptyDescription="Crea entregables parciales para proyectos de asesoría, capacitación o software."
        emptyAction={canCreateHito ? <button onClick={() => setDrawerOpen(true)} className="btn-precision-secondary">+ Nuevo Hito</button> : null}
        columns={[
          { key: 'consecutivoOS', label: 'Orden', render: (h) => <span className="font-data font-semibold">{h.consecutivoOS || '—'}</span> },
          { key: 'titulo', label: 'Hito / Entregable', render: (h) => <span className="font-semibold">{h.titulo}</span> },
          { key: 'porcentajeCobro', label: '% Cobro', align: 'center', render: (h) => <span className="font-data">{h.porcentajeCobro}%</span> },
          { key: 'montoHitoCOP', label: 'Monto', align: 'right', render: (h) => `$${Number(h.montoHitoCOP || 0).toLocaleString('es-CO')}` },
          { key: 'fechaCompromiso', label: 'Compromiso', render: (h) => <span className="font-data">{h.fechaCompromiso || '—'}</span> },
          { key: 'estado', label: 'Estado', render: (h) => <ErpStatusBadge status={h.estado} /> },
          {
            key: 'acciones',
            label: '',
            align: 'right',
            render: (h) => (
              <div className="flex justify-end items-center gap-1.5">
                {h.evidenciaUrl && (
                  <a href={h.evidenciaUrl} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-[#234c74] dark:text-[#f7931b] underline mr-1">
                    Evidencia
                  </a>
                )}
                {h.estado === 'pendiente' && (
                  <label className="btn-precision-secondary h-7 px-2.5 text-[11px] cursor-pointer">
                    <Upload className="w-3 h-3" /> Subir Evidencia
                    <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => handleProgress(h, 'en_curso', e.target.files?.[0])} className="hidden" />
                  </label>
                )}
                {esDir && ['pendiente', 'en_curso'].includes(h.estado) && (
                  <button onClick={() => handleProgress(h, 'aprobado_cliente', null)} disabled={busy} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold">
                    Aprobar Cliente
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ErpDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Nuevo Hito de Proyecto">
        <form onSubmit={handleCreate} className="space-y-3">
          <ErpField label="Orden de Servicio" required>
            <select value={form.osId} onChange={(e) => setForm({ ...form, osId: e.target.value })} className="input-precision w-full" required>
              <option value="">Seleccionar orden...</option>
              {osProyectos.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
            </select>
          </ErpField>
          <ErpField label="Nombre del hito" required><input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="input-precision w-full" required /></ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="% Cobro"><input type="number" min="1" max="100" value={form.porcentajeCobro} onChange={(e) => setForm({ ...form, porcentajeCobro: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
            <ErpField label="Monto (COP)"><input type="number" min="0" value={form.montoHitoCOP} onChange={(e) => setForm({ ...form, montoHitoCOP: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
          </div>
          <ErpField label="Fecha compromiso"><input type="date" value={form.fechaCompromiso} onChange={(e) => setForm({ ...form, fechaCompromiso: e.target.value })} className="input-precision w-full" /></ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Crear Hito</button>
        </form>
      </ErpDrawer>
    </div>
  );
}
