import React, { useMemo, useState } from 'react';
import { Microscope, Package, Truck, Thermometer, Wrench, Search, CheckCircle2, AlertTriangle, Upload } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { calcularPoliticaStock } from '../../../utils/erpCore';
import {
  createRemisionLogistica,
  saveEquipoOs,
  saveInventarioLabItem,
  saveProveedorErp,
  saveTemperaturaLab,
  uploadErpFile,
} from '../../../services/erpService';

export default function ErpLaboratorio() {
  const { user } = useAuthStore();
  const { ordenes, equiposOs, remisiones, inventarioLab, proveedores, temperaturaLab, movimientosInv } = useErpBootstrap();
  const [tab, setTab] = useState('equipos');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const [eqForm, setEqForm] = useState({ osId: '', equipo: '', marca: '', modelo: '', serial: '', codigoInterno: '', magnitud: 'Masa', accesorios: '' });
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
    if (!os) return notify('err', 'Selecciona una OS.');
    setBusy(true);
    try {
      await saveEquipoOs({ ...eqForm, consecutivoOS: os.consecutivoOS, estadoEquipo: 'en_proceso' });
      setEqForm({ ...eqForm, equipo: '', serial: '', codigoInterno: '' });
      notify('ok', 'Equipo ingresado en OS.');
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
      await saveEquipoOs(
        {
          ...eq,
          estadoEquipo: 'pendiente_liberacion',
          certificadoStoragePath: up.storagePath,
          certificadoUrl: up.url,
          fechaCertificado: new Date().toISOString().slice(0, 10),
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
        return notify('err', 'Debes adjuntar al menos 1 foto para salidas/retornos.');
      }
      const res = await createRemisionLogistica(
        {
          ...remForm,
          ...(isSalida ? { fotosSalidaUrls: urls } : {}),
          ...(isRetorno ? { fotosRetornoUrls: urls } : {}),
        },
        user.id
      );
      setRemFiles([]);
      notify('ok', `Remisión ${res.consecutivo} registrada.`);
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
            <Microscope className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M4 & M4.1 · Laboratorio, Logística & Inventario Dual</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />
            </div>
            <p className="text-xs text-slate-500">Equipos en custodia, remisiones con fotos, vitrina propia (stockEnDemo), proveedores EX-02 y condiciones ambientales.</p>
          </div>
        </div>
        <div className="relative w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Serial, código, OS..." className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'equipos', label: `Equipos OS (${equiposOs.length})`, icon: Wrench },
          { id: 'logistica', label: `Logística M4.1 (${remisiones.length})`, icon: Truck },
          { id: 'inventario', label: `Vitrina & Stock (${inventarioLab.length})`, icon: Package },
          { id: 'proveedores', label: `Proveedores EX-02 (${proveedores.length})`, icon: Truck },
          { id: 'ambiente', label: `Temp/HR (${temperaturaLab.length})`, icon: Thermometer },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${tab === t.id ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900'}`}>
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'equipos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveEquipo} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">Ingresar Equipo a OS (Carril B)</h2>
            <select value={eqForm.osId} onChange={(e) => setEqForm({ ...eqForm, osId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required>
              <option value="">Seleccionar OS...</option>
              {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
            </select>
            <input value={eqForm.equipo} onChange={(e) => setEqForm({ ...eqForm, equipo: e.target.value })} placeholder="Nombre equipo *" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
            <div className="grid grid-cols-2 gap-2">
              <input value={eqForm.serial} onChange={(e) => setEqForm({ ...eqForm, serial: e.target.value })} placeholder="Serial" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
              <input value={eqForm.codigoInterno} onChange={(e) => setEqForm({ ...eqForm, codigoInterno: e.target.value })} placeholder="Código interno" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
            </div>
            <input value={eqForm.accesorios} onChange={(e) => setEqForm({ ...eqForm, accesorios: e.target.value })} placeholder="Accesorios recibidos" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Registrar Equipo</button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {filteredEquipos.map((eq) => (
              <div key={eq.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-extrabold text-[#234c74] dark:text-[#f7931b] mr-2">{eq.consecutivoOS}</span>
                  <span className="font-bold">{eq.equipo}</span> · Serial: {eq.serial || '—'} · Estado: <b>{eq.estadoEquipo}</b>
                </div>
                <label className="px-3 py-1.5 rounded-lg bg-[#f7931b]/15 text-[#f7931b] font-bold cursor-pointer flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" /> {eq.certificadoUrl ? 'Reemplazar PDF' : 'Subir Certificado'}
                  <input type="file" accept="application/pdf" onChange={(e) => handleUploadCert(eq, e.target.files?.[0])} className="hidden" />
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'logistica' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleCreateRemision} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">Nueva Remisión / Acta M4.1</h2>
            <select value={remForm.tipo} onChange={(e) => setRemForm({ ...remForm, tipo: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent">
              {['ingreso_cliente', 'salida_cliente', 'salida_subcontratacion', 'retorno_subcontratacion', 'despacho_venta', 'despacho_muestra_demo', 'retorno_muestra_demo'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={remForm.osId} onChange={(e) => setRemForm({ ...remForm, osId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent">
              <option value="">OS asociada (opcional)...</option>
              {ordenes.map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
            </select>
            <input value={remForm.clienteNombre} onChange={(e) => setRemForm({ ...remForm, clienteNombre: e.target.value })} placeholder="Cliente / Destinatario" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
            {['despacho_muestra_demo', 'retorno_muestra_demo', 'despacho_venta'].includes(remForm.tipo) && (
              <div className="grid grid-cols-2 gap-2">
                <select value={remForm.inventarioItemId} onChange={(e) => setRemForm({ ...remForm, inventarioItemId: e.target.value })} className="px-3 py-2 text-xs rounded-xl border bg-transparent">
                  <option value="">Ítem vitrina...</option>
                  {inventarioLab.map((i) => <option key={i.id} value={i.id}>{i.descripcion || i.nombre}</option>)}
                </select>
                <input type="number" min="1" value={remForm.cantidad} onChange={(e) => setRemForm({ ...remForm, cantidad: Number(e.target.value) })} placeholder="Cantidad" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
              </div>
            )}
            {['salida_subcontratacion', 'despacho_muestra_demo'].includes(remForm.tipo) && (
              <input type="date" value={remForm.fechaEstimadaRetorno} onChange={(e) => setRemForm({ ...remForm, fechaEstimadaRetorno: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
            )}
            <input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setRemFiles(Array.from(e.target.files || []))} className="text-xs" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Emitir Remisión</button>
          </form>
          <div className="lg:col-span-2 space-y-2">
            {remisiones.map((r) => (
              <div key={r.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3 text-xs flex justify-between">
                <span><b>{r.consecutivo}</b> · {r.tipo} · {r.clienteNombre || '—'}</span>
                <span className="text-slate-500">{r.condicionFisica}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'inventario' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={(e) => { e.preventDefault(); saveInventarioLabItem(invForm).then(() => notify('ok', 'Ítem guardado en vitrina.')); }} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">Ítem Vitrina / Repuesto (Carril A)</h2>
            <input value={invForm.descripcion} onChange={(e) => setInvForm({ ...invForm, descripcion: e.target.value })} placeholder="Descripción ítem" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="0" value={invForm.stockActual} onChange={(e) => setInvForm({ ...invForm, stockActual: Number(e.target.value) })} placeholder="Stock actual" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
              <input type="number" min="0" value={invForm.stockMinimoSeguridad} onChange={(e) => setInvForm({ ...invForm, stockMinimoSeguridad: Number(e.target.value) })} placeholder="Mínimo" className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
            </div>
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Guardar Ítem</button>
          </form>
          <div className="lg:col-span-2 space-y-2">
            {inventarioLab.map((item) => {
              const pol = calcularPoliticaStock(item, movimientosInv);
              return (
                <div key={item.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3 text-xs flex justify-between">
                  <span><b>{item.descripcion || item.nombre}</b> · Disponible: <b>{pol.stockDisponible}</b> (Demo: {item.stockEnDemo || 0})</span>
                  <span className="text-slate-500">Reorden: {pol.puntoReorden} · Sugerido compra: {pol.cantidadSugeridaCompra}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'proveedores' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={(e) => { e.preventDefault(); saveProveedorErp(provForm).then(() => notify('ok', 'Proveedor guardado.')); }} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">Proveedor / Laboratorio EX-02</h2>
            <input value={provForm.razonSocial} onChange={(e) => setProvForm({ ...provForm, razonSocial: e.target.value })} placeholder="Razón Social" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
            <input type="date" value={provForm.acreditacionVigenciaHasta} onChange={(e) => setProvForm({ ...provForm, acreditacionVigenciaHasta: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Guardar Proveedor</button>
          </form>
          <div className="lg:col-span-2 space-y-2">
            {proveedores.map((p) => (
              <div key={p.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3 text-xs flex justify-between">
                <span><b>{p.razonSocial}</b> · {p.nivelAcreditacion} · Pago: {p.condicionPagoProveedor}</span>
                <span>ONAC hasta: {p.acreditacionVigenciaHasta || 'N/A'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'ambiente' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={(e) => { e.preventDefault(); saveTemperaturaLab(tempForm, user.id).then(() => notify('ok', 'Lectura ambiental guardada.')); }} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">Registro Temperatura / HR</h2>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.1" value={tempForm.temperaturaC} onChange={(e) => setTempForm({ ...tempForm, temperaturaC: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
              <input type="number" step="0.1" value={tempForm.humedadRelativaPct} onChange={(e) => setTempForm({ ...tempForm, humedadRelativaPct: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border bg-transparent" />
            </div>
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Registrar Lectura</button>
          </form>
          <div className="lg:col-span-2 space-y-2">
            {temperaturaLab.map((t) => (
              <div key={t.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3 text-xs flex justify-between">
                <span><b>{t.area}</b> · {t.temperaturaC}°C · {t.humedadRelativaPct ?? t.humedadPct}% HR</span>
                <span className="text-slate-500">{t.createdAt}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.laboratorio} />
    </div>
  );
}
