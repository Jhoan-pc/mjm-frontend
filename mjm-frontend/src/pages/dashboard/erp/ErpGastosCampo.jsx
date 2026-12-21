import React, { useState } from 'react';
import { Receipt, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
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
import { aprobarGastoCampo, createGastoCampo } from '../../../services/erpService';

const CAT_LABELS = {
  viaticos: 'Viáticos',
  peajes: 'Peajes',
  hospedaje: 'Hospedaje',
  alimentacion: 'Alimentación',
  transporte_equipo: 'Transporte de equipo',
  insumos_urgentes: 'Insumos urgentes',
};

const MEDIO_LABELS = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta_corporativa: 'Tarjeta corporativa',
};

const SOPORTE_LABELS = {
  factura_electronica: 'Factura electrónica',
  cuenta_cobro: 'Cuenta de cobro',
  recibo_caja: 'Recibo de caja',
  tiquete_pos: 'Tiquete POS',
};

export default function ErpGastosCampo() {
  const { user, isSuperAdmin } = useAuthStore();
  const { gastosCampo, ordenes } = useErpBootstrap();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({ categoria: 'viaticos', descripcion: '', montoCOP: 0, medioPago: 'efectivo', tipoSoporte: 'factura_electronica', osId: '', nitProveedor: '', fechaGasto: today });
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
      setDrawerOpen(false);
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
      setMsg({ type: 'ok', text: 'Gasto aprobado e imputado al margen real.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const totalMonto = (gastosCampo || []).reduce((acc, g) => acc + (Number(g.montoCOP) || 0), 0);
  const pendientes = (gastosCampo || []).filter((g) => g.estado === 'registrado').length;

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={Receipt}
        title="Gastos de Campo"
        guideKey="gastos"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
        actions={(
          <button onClick={() => setDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Registrar Gasto
          </button>
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Total Registrado" value={`$${totalMonto.toLocaleString('es-CO')}`} icon={Receipt} tone="navy" />
        <ErpStatCard label="Por Aprobar" value={pendientes} icon={AlertTriangle} tone="amber" />
        <ErpStatCard label="Comprobantes" value={gastosCampo.length} icon={CheckCircle2} tone="emerald" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <ErpDataTable
        rows={gastosCampo}
        emptyIcon={Receipt}
        emptyTitle="Sin gastos registrados"
        emptyDescription="Registra viáticos, peajes o insumos en ruta con su soporte fotográfico."
        emptyAction={<button onClick={() => setDrawerOpen(true)} className="btn-precision-secondary">+ Registrar Gasto</button>}
        columns={[
          { key: 'descripcion', label: 'Descripción', render: (g) => <span className="font-semibold">{g.descripcion}</span> },
          { key: 'categoria', label: 'Categoría', render: (g) => CAT_LABELS[g.categoria] || g.categoria },
          { key: 'consecutivoOS', label: 'Orden', render: (g) => <span className="font-data">{g.consecutivoOS || 'General'}</span> },
          { key: 'estado', label: 'Estado', render: (g) => <ErpStatusBadge status={g.estado} /> },
          { key: 'montoCOP', label: 'Monto', align: 'right', render: (g) => `$${Number(g.montoCOP || 0).toLocaleString('es-CO')}` },
          {
            key: 'acciones',
            label: '',
            align: 'right',
            render: (g) => (
              <div className="flex justify-end items-center gap-2">
                {g.soporteFotoUrl && (
                  <a href={g.soporteFotoUrl} target="_blank" rel="noreferrer" className="text-[11px] font-semibold underline text-[#234c74] dark:text-[#f7931b]">
                    Ver Soporte
                  </a>
                )}
                {puedeAprobar && g.estado === 'registrado' && (
                  <button onClick={() => handleApprove(g)} disabled={busy} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold">Aprobar</button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ErpDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Registrar Gasto de Campo">
        <form onSubmit={handleSubmit} className="space-y-3">
          <ErpField label="Categoría">
            <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="input-precision w-full">
              {Object.entries(CAT_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
            </select>
          </ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Medio de pago">
              <select value={form.medioPago} onChange={(e) => setForm({ ...form, medioPago: e.target.value })} className="input-precision w-full">
                {Object.entries(MEDIO_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
              </select>
            </ErpField>
            <ErpField label="Tipo de soporte">
              <select value={form.tipoSoporte} onChange={(e) => setForm({ ...form, tipoSoporte: e.target.value })} className="input-precision w-full">
                {Object.entries(SOPORTE_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
              </select>
            </ErpField>
          </div>
          <ErpField label="Descripción" required><input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="input-precision w-full" required /></ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Monto (COP)" required><input type="number" min="1" value={form.montoCOP} onChange={(e) => setForm({ ...form, montoCOP: Number(e.target.value) })} className="input-precision w-full font-data" required /></ErpField>
            <ErpField label="Fecha del gasto"><input type="date" value={form.fechaGasto} onChange={(e) => setForm({ ...form, fechaGasto: e.target.value })} className="input-precision w-full" /></ErpField>
          </div>
          <ErpField label="NIT / Cédula proveedor"><input value={form.nitProveedor} onChange={(e) => setForm({ ...form, nitProveedor: e.target.value })} placeholder="Opcional" className="input-precision w-full font-data" /></ErpField>
          <ErpField label="Orden asociada (opcional)">
            <select value={form.osId} onChange={(e) => setForm({ ...form, osId: e.target.value })} className="input-precision w-full">
              <option value="">Gasto general</option>
              {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
            </select>
          </ErpField>
          <ErpField label="Soporte fotográfico / PDF" required><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setSoporteFile(e.target.files?.[0] || null)} className="text-xs" required /></ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Enviar Gasto</button>
        </form>
      </ErpDrawer>
    </div>
  );
}
