import React, { useMemo, useState } from 'react';
import { Microscope, Package, Truck, Thermometer, Wrench, Search, CheckCircle2, AlertTriangle, Upload, Plus } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import {
  ErpDataTable,
  ErpDrawer,
  ErpField,
  ErpPageHeader,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { calcularPoliticaStock } from '../../../utils/erpCore';
import {
  createRemisionLogistica,
  saveEquipoOs,
  saveInventarioLabItem,
  saveProveedorErp,
  saveTemperaturaLab,
  uploadErpFile,
} from '../../../services/erpService';

const REMISION_LABELS = {
  ingreso_cliente: 'Ingreso de cliente',
  salida_cliente: 'Entrega a cliente',
  salida_subcontratacion: 'Salida a subcontratación',
  retorno_subcontratacion: 'Retorno de subcontratación',
  despacho_venta: 'Despacho por venta',
  despacho_muestra_demo: 'Despacho muestra / demo',
  retorno_muestra_demo: 'Retorno muestra / demo',
};

const ACRED_LABELS = {
  acreditado_onac: 'Acreditado ONAC',
  trazable: 'Trazable',
  trazable_no_acreditado: 'Trazable (no acreditado)',
  mantenimiento_especializado: 'Mantenimiento especializado',
  suministros: 'Suministros',
  fabricante: 'Fabricante',
};

const CONDICION_LABELS = {
  conforme: 'Conforme',
  observacion: 'Con observación',
  danado: 'Dañado',
};

export default function ErpLaboratorio() {
  const { user, isSuperAdmin } = useAuthStore();
  const { ordenes, equiposOs, remisiones, inventarioLab, proveedores, temperaturaLab, movimientosInv } = useErpBootstrap();
  const [tab, setTab] = useState('equipos');
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const [eqForm, setEqForm] = useState({ osId: '', equipo: '', marca: '', modelo: '', serial: '', codigoInterno: '', magnitud: 'Masa', instrumentId: '', resultadoConformidad: 'Conforme', accesorios: '' });
  const [remForm, setRemForm] = useState({ osId: '', tipo: 'ingreso_cliente', clienteNombre: '', inventarioItemId: '', cantidad: 1, fechaEstimadaRetorno: '', observaciones: '' });
  const [remFiles, setRemFiles] = useState([]);
  const [invForm, setInvForm] = useState({ descripcion: '', codigo: '', politicaReposicion: 'kanban_minmax', stockActual: 0, stockMinimoSeguridad: 2, stockMaximo: 10, costoUnitarioPromedioCOP: 0 });
  const [provForm, setProvForm] = useState({ razonSocial: '', nit: '', nivelAcreditacion: 'acreditado_onac', acreditacionVigenciaHasta: '', condicionPagoProveedor: 'credito_proveedor' });
  const [tempForm, setTempForm] = useState({ area: 'Laboratorio Principal', temperaturaC: 20, humedadRelativaPct: 50 });

  const qNorm = normalizeSearchText(search);
  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const filteredEquipos = useMemo(
    () => (equiposOs || []).filter((e) => !qNorm || normalizeSearchText(`${e.equipo} ${e.serial} ${e.codigoInterno} ${e.modelo} ${e.consecutivoOS}`).includes(qNorm)),
    [equiposOs, qNorm]
  );

  const handleSaveEquipo = async (e) => {
    e.preventDefault();
    const os = ordenes.find((o) => o.id === eqForm.osId);
    if (!os) return notify('err', 'Selecciona una orden.');
    setBusy(true);
    try {
      await saveEquipoOs({ ...eqForm, consecutivoOS: os.consecutivoOS, estadoEquipo: 'en_proceso' });
      setEqForm({ ...eqForm, equipo: '', serial: '', codigoInterno: '' });
      setDrawerOpen(false);
      notify('ok', 'Equipo ingresado en orden.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadCert = async (eq, file) => {
    if (!file) return;
    setBusy(true);
    try {
      const up = await uploadErpFile('certificados', eq.osId, file);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      await saveEquipoOs(
        {
          ...eq,
          estadoEquipo: eq.estadoEquipo === 'liberado' ? 'liberado' : 'pendiente_liberacion',
          certificadoStoragePath: up.storagePath,
          certificadoUrl: up.url,
          fechaCertificado: today,
        },
        eq.id
      );
      notify('ok', `Certificado cargado para ${eq.equipo}.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRemision = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const urls = [];
      for (const f of remFiles) {
        const up = await uploadErpFile('logistica', remForm.osId || 'general', f);
        urls.push(up.url);
      }
      const isSalida = ['salida_subcontratacion', 'despacho_muestra_demo'].includes(remForm.tipo);
      const isRetorno = ['retorno_subcontratacion', 'retorno_muestra_demo'].includes(remForm.tipo);
      if ((isSalida || isRetorno) && urls.length === 0) {
        setBusy(false);
        return notify('err', 'Adjunta al menos 1 foto para salidas/retornos.');
      }
      const res = await createRemisionLogistica({ ...remForm, ...(isSalida ? { fotosSalidaUrls: urls } : {}), ...(isRetorno ? { fotosRetornoUrls: urls } : {}) }, user.id);
      setRemFiles([]);
      setDrawerOpen(false);
      notify('ok', `Remisión ${res.consecutivo} registrada.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const puedeCrearProveedor = isSuperAdmin || ['mjm_gerente', 'mjm_admin'].includes(user?.rol);
  const puedeCrearInventario = isSuperAdmin || ['mjm_gerente', 'mjm_admin'].includes(user?.rol);
  const puedeVerCta = (tab !== 'proveedores' || puedeCrearProveedor) && (tab !== 'inventario' || puedeCrearInventario);
  const ctaLabel = tab === 'equipos' ? 'Ingresar Equipo' : tab === 'logistica' ? 'Nueva Remisión' : tab === 'inventario' ? 'Nuevo Ítem' : tab === 'proveedores' ? 'Nuevo Proveedor' : 'Registrar Lectura';

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={Microscope}
        title="Laboratorio & Logística"
        guideKey="laboratorio"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />}
        actions={(
          <>
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Serial, código, orden..." className="input-precision w-full pl-8" />
            </div>
            {puedeVerCta && (
              <button onClick={() => setDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] text-white text-xs font-semibold flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> {ctaLabel}
              </button>
            )}
          </>
        )}
      />

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'equipos', label: `Equipos (${equiposOs.length})`, icon: Wrench },
          { id: 'logistica', label: `Logística (${remisiones.length})`, icon: Truck },
          { id: 'inventario', label: `Vitrina & Stock (${inventarioLab.length})`, icon: Package },
          { id: 'proveedores', label: `Proveedores (${proveedores.length})`, icon: Truck },
          { id: 'ambiente', label: `Temp / HR (${temperaturaLab.length})`, icon: Thermometer },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${tab === t.id ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'equipos' && (
        <ErpDataTable
          rows={filteredEquipos}
          emptyIcon={Wrench}
          emptyTitle="Sin equipos en laboratorio"
          emptyDescription="Ingresa equipos vinculados a una orden para cargar sus certificados."
          columns={[
            { key: 'consecutivoOS', label: 'Orden', render: (e) => <span className="font-data font-bold text-[#234c74] dark:text-[#f7931b]">{e.consecutivoOS}</span> },
            { key: 'equipo', label: 'Equipo', render: (e) => <span className="font-semibold">{e.equipo}</span> },
            { key: 'serial', label: 'Serial', render: (e) => <span className="font-data">{e.serial || '—'}</span> },
            { key: 'estadoEquipo', label: 'Estado', render: (e) => <ErpStatusBadge status={e.estadoEquipo} /> },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (eq) => (
                <label className="px-2.5 py-1 rounded-md bg-[#f7931b]/15 text-[#f7931b] font-semibold cursor-pointer inline-flex items-center gap-1 text-[11px]">
                  <Upload className="w-3 h-3" /> {eq.certificadoUrl ? 'Reemplazar PDF' : 'Subir Certificado'}
                  <input type="file" accept="application/pdf" onChange={(e) => handleUploadCert(eq, e.target.files?.[0])} className="hidden" />
                </label>
              ),
            },
          ]}
        />
      )}

      {tab === 'logistica' && (
        <ErpDataTable
          rows={remisiones}
          emptyIcon={Truck}
          emptyTitle="Sin remisiones logísticas"
          columns={[
            { key: 'consecutivo', label: 'Remisión', render: (r) => <span className="font-data font-bold">{r.consecutivo}</span> },
            { key: 'tipo', label: 'Tipo', render: (r) => REMISION_LABELS[r.tipo] || r.tipo },
            { key: 'clienteNombre', label: 'Destinatario', render: (r) => r.clienteNombre || '—' },
            { key: 'condicionFisica', label: 'Condición', render: (r) => CONDICION_LABELS[r.condicionFisica] || r.condicionFisica || '—' },
          ]}
        />
      )}

      {tab === 'inventario' && (
        <ErpDataTable
          rows={inventarioLab.map((item) => ({ ...item, pol: calcularPoliticaStock(item, movimientosInv) }))}
          emptyIcon={Package}
          emptyTitle="Sin ítems en inventario"
          columns={[
            { key: 'descripcion', label: 'Ítem', render: (i) => <span className="font-semibold">{i.descripcion || i.nombre}</span> },
            { key: 'disponible', label: 'Disponible', align: 'right', render: (i) => i.pol.stockDisponible },
            { key: 'demo', label: 'En Demo', align: 'right', render: (i) => i.stockEnDemo || 0 },
            { key: 'reorden', label: 'Punto Reorden', align: 'right', render: (i) => i.pol.puntoReorden },
            { key: 'sugerido', label: 'Sugerido Compra', align: 'right', render: (i) => i.pol.cantidadSugeridaCompra },
          ]}
        />
      )}

      {tab === 'proveedores' && (
        <ErpDataTable
          rows={proveedores}
          emptyIcon={Truck}
          emptyTitle="Sin proveedores registrados"
          columns={[
            { key: 'razonSocial', label: 'Razón Social', render: (p) => <span className="font-semibold">{p.razonSocial}</span> },
            { key: 'nivelAcreditacion', label: 'Acreditación', render: (p) => ACRED_LABELS[p.nivelAcreditacion] || p.nivelAcreditacion },
            { key: 'acreditacionVigenciaHasta', label: 'Vigencia ONAC', render: (p) => <span className="font-data">{p.acreditacionVigenciaHasta || 'N/A'}</span> },
          ]}
        />
      )}

      {tab === 'ambiente' && (
        <ErpDataTable
          rows={temperaturaLab}
          emptyIcon={Thermometer}
          emptyTitle="Sin lecturas ambientales"
          columns={[
            { key: 'area', label: 'Área', render: (t) => <span className="font-semibold">{t.area}</span> },
            { key: 'temperaturaC', label: 'Temperatura', align: 'right', render: (t) => `${t.temperaturaC} °C` },
            { key: 'humedad', label: 'Humedad Relativa', align: 'right', render: (t) => `${t.humedadRelativaPct ?? t.humedadPct} %` },
            { key: 'createdAt', label: 'Fecha', render: (t) => <span className="font-data text-slate-500">{String(t.createdAt || '').slice(0, 16)}</span> },
          ]}
        />
      )}

      <ErpDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={ctaLabel}>
        {tab === 'equipos' && (
          <form onSubmit={handleSaveEquipo} className="space-y-3">
            <ErpField label="Orden de Servicio" required>
              <select value={eqForm.osId} onChange={(e) => setEqForm({ ...eqForm, osId: e.target.value })} className="input-precision w-full" required>
                <option value="">Seleccionar orden...</option>
                {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
              </select>
            </ErpField>
            <ErpField label="Nombre del equipo" required><input value={eqForm.equipo} onChange={(e) => setEqForm({ ...eqForm, equipo: e.target.value })} className="input-precision w-full" required /></ErpField>
            <div className="grid grid-cols-2 gap-2">
              <ErpField label="Serial"><input value={eqForm.serial} onChange={(e) => setEqForm({ ...eqForm, serial: e.target.value })} className="input-precision w-full" /></ErpField>
              <ErpField label="Código interno"><input value={eqForm.codigoInterno} onChange={(e) => setEqForm({ ...eqForm, codigoInterno: e.target.value })} className="input-precision w-full" /></ErpField>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <ErpField label="ID Instrumento Cliente (sync)">
                <input value={eqForm.instrumentId} onChange={(e) => setEqForm({ ...eqForm, instrumentId: e.target.value })} placeholder="Opcional (sincronía Fase 1)" className="input-precision w-full font-data" />
              </ErpField>
              <ErpField label="Conformidad">
                <select value={eqForm.resultadoConformidad} onChange={(e) => setEqForm({ ...eqForm, resultadoConformidad: e.target.value })} className="input-precision w-full">
                  <option value="Conforme">Conforme</option>
                  <option value="No Conforme">No Conforme</option>
                </select>
              </ErpField>
            </div>
            <ErpField label="Accesorios recibidos"><input value={eqForm.accesorios} onChange={(e) => setEqForm({ ...eqForm, accesorios: e.target.value })} className="input-precision w-full" /></ErpField>
            <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Registrar Equipo</button>
          </form>
        )}
        {tab === 'logistica' && (
          <form onSubmit={handleCreateRemision} className="space-y-3">
            <ErpField label="Tipo de movimiento">
              <select value={remForm.tipo} onChange={(e) => setRemForm({ ...remForm, tipo: e.target.value })} className="input-precision w-full">
                {Object.entries(REMISION_LABELS)
                  .filter(([k]) => user?.rol !== 'mjm_apoyo' || ['despacho_muestra_demo', 'retorno_muestra_demo', 'despacho_venta', 'salida_mantenimiento'].includes(k))
                  .map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
              </select>
            </ErpField>
            <ErpField label="Orden asociada">
              <select value={remForm.osId} onChange={(e) => setRemForm({ ...remForm, osId: e.target.value })} className="input-precision w-full">
                <option value="">Opcional...</option>
                {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
              </select>
            </ErpField>
            <ErpField label="Cliente / Destinatario"><input value={remForm.clienteNombre} onChange={(e) => setRemForm({ ...remForm, clienteNombre: e.target.value })} className="input-precision w-full" /></ErpField>
            {['despacho_muestra_demo', 'retorno_muestra_demo', 'despacho_venta'].includes(remForm.tipo) && (
              <div className="grid grid-cols-2 gap-2">
                <ErpField label="Ítem vitrina">
                  <select value={remForm.inventarioItemId} onChange={(e) => setRemForm({ ...remForm, inventarioItemId: e.target.value })} className="input-precision w-full">
                    <option value="">Seleccionar...</option>
                    {inventarioLab.map((i) => <option key={i.id} value={i.id}>{i.descripcion || i.nombre}</option>)}
                  </select>
                </ErpField>
                <ErpField label="Cantidad"><input type="number" min="1" value={remForm.cantidad} onChange={(e) => setRemForm({ ...remForm, cantidad: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
              </div>
            )}
            <ErpField label="Evidencia fotográfica / PDF"><input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setRemFiles(Array.from(e.target.files || []))} className="text-xs" /></ErpField>
            <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Emitir Remisión</button>
          </form>
        )}
        {tab === 'inventario' && (
          <form onSubmit={(e) => { e.preventDefault(); setBusy(true); saveInventarioLabItem(invForm).then(() => { setDrawerOpen(false); notify('ok', 'Ítem guardado.'); }).catch((err) => notify('err', err.message)).finally(() => setBusy(false)); }} className="space-y-3">
            <ErpField label="Descripción" required><input value={invForm.descripcion} onChange={(e) => setInvForm({ ...invForm, descripcion: e.target.value })} className="input-precision w-full" required /></ErpField>
            <div className="grid grid-cols-2 gap-2">
              <ErpField label="Stock actual"><input type="number" min="0" value={invForm.stockActual} onChange={(e) => setInvForm({ ...invForm, stockActual: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
              <ErpField label="Stock mínimo"><input type="number" min="0" value={invForm.stockMinimoSeguridad} onChange={(e) => setInvForm({ ...invForm, stockMinimoSeguridad: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
            </div>
            <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Ítem</button>
          </form>
        )}
        {tab === 'proveedores' && (
          <form onSubmit={(e) => { e.preventDefault(); setBusy(true); saveProveedorErp(provForm).then(() => { setDrawerOpen(false); notify('ok', 'Proveedor guardado.'); }).catch((err) => notify('err', err.message)).finally(() => setBusy(false)); }} className="space-y-3">
            <ErpField label="Razón Social" required><input value={provForm.razonSocial} onChange={(e) => setProvForm({ ...provForm, razonSocial: e.target.value })} className="input-precision w-full" required /></ErpField>
            <ErpField label="Vigencia Acreditación"><input type="date" value={provForm.acreditacionVigenciaHasta} onChange={(e) => setProvForm({ ...provForm, acreditacionVigenciaHasta: e.target.value })} className="input-precision w-full" /></ErpField>
            <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Proveedor</button>
          </form>
        )}
        {tab === 'ambiente' && (
          <form onSubmit={(e) => { e.preventDefault(); setBusy(true); saveTemperaturaLab(tempForm, user.id).then(() => { setDrawerOpen(false); notify('ok', 'Lectura guardada.'); }).catch((err) => notify('err', err.message)).finally(() => setBusy(false)); }} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <ErpField label="Temperatura (°C)"><input type="number" step="0.1" value={tempForm.temperaturaC} onChange={(e) => setTempForm({ ...tempForm, temperaturaC: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
              <ErpField label="Humedad Relativa (%)"><input type="number" step="0.1" value={tempForm.humedadRelativaPct} onChange={(e) => setTempForm({ ...tempForm, humedadRelativaPct: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
            </div>
            <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Registrar Lectura</button>
          </form>
        )}
      </ErpDrawer>
    </div>
  );
}
