import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Percent, Lock, Unlock, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import {
  ErpActionModal,
  ErpDrawer,
  ErpEmptyState,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { syncDesviacionDesdePrecio, syncHijoDesdeDesviacion } from '../../../utils/erpCore';
import { applyAnnualIpcToPadre, saveServicioHijo, saveServicioPadre } from '../../../services/erpService';

const LINEAS_LABELS = {
  calibracion: 'Calibración',
  verificacion: 'Verificación',
  mantenimiento: 'Mantenimiento',
  asesoria_consultoria: 'Asesoría y Consultoría',
  planes_aseguramiento: 'Planes de Aseguramiento',
  capacitacion: 'Capacitación',
  software_saas: 'Software SaaS',
  suministros_industriales: 'Suministros Industriales',
};

export default function ErpCatalogo() {
  const { catalogo } = useErpBootstrap();
  const [search, setSearch] = useState('');
  const [lineaFiltro, setLineaFiltro] = useState('todas');
  const [ipcPct, setIpcPct] = useState(5.2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [drawerMode, setDrawerMode] = useState(null); // null | 'padre' | 'hijo'
  const [ipcModal, setIpcModal] = useState({ open: false, padre: null, hijosCount: 0 });

  const [padreForm, setPadreForm] = useState({ lineaNegocio: 'calibracion', nombre: '', precioBasePadreCOP: 100000 });
  const [hijoForm, setHijoForm] = useState({
    padreId: '',
    nombre: '',
    unidad: 'equipo',
    modoPricing: 'herencia_pct',
    desviacionPct: 0,
    precioHijoCOP: 100000,
    tarifaCongelada: false,
    costoBaseEstCOP: 40000,
    codigoProductoSiigo: '',
  });

  const padres = useMemo(
    () => (catalogo || []).filter((c) => c.tipo === 'padre' && (lineaFiltro === 'todas' || c.lineaNegocio === lineaFiltro)),
    [catalogo, lineaFiltro]
  );

  const hijosPorPadre = useMemo(() => {
    const qNorm = normalizeSearchText(search);
    const map = new Map();
    for (const c of catalogo || []) {
      if (c.tipo !== 'hijo') continue;
      if (qNorm && !normalizeSearchText(`${c.nombre} ${c.codigoProductoSiigo} ${c.unidad}`).includes(qNorm)) continue;
      const arr = map.get(c.padreId) || [];
      arr.push(c);
      map.set(c.padreId, arr);
    }
    return map;
  }, [catalogo, search]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const selectedPadre = (catalogo || []).find((p) => p.id === hijoForm.padreId);

  const handleSelectPadre = (padreId) => {
    const p = (catalogo || []).find((c) => c.id === padreId);
    if (!p) return setHijoForm({ ...hijoForm, padreId });
    const synced = syncHijoDesdeDesviacion({ ...hijoForm, padreId }, p);
    setHijoForm({ ...synced, lineaNegocio: p.lineaNegocio });
  };

  const handleSavePadre = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveServicioPadre(padreForm);
      setPadreForm({ ...padreForm, nombre: '' });
      setDrawerMode(null);
      notify('ok', 'Categoría base guardada.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveHijo = async (e) => {
    e.preventDefault();
    if (!selectedPadre) return notify('err', 'Selecciona una categoría base.');
    setBusy(true);
    try {
      await saveServicioHijo({ ...hijoForm, lineaNegocio: selectedPadre.lineaNegocio });
      setHijoForm({ ...hijoForm, nombre: '', codigoProductoSiigo: '' });
      setDrawerMode(null);
      notify('ok', 'Tarifa agregada al catálogo.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmApplyIpc = async () => {
    if (!ipcModal.padre) return;
    const hijos = (catalogo || []).filter((c) => c.tipo === 'hijo' && c.padreId === ipcModal.padre.id);
    const clampedIpc = Math.max(0, Math.min(30, Number(ipcPct) || 0));
    setBusy(true);
    try {
      await applyAnnualIpcToPadre(ipcModal.padre, hijos, clampedIpc);
      notify('ok', `Reajuste +${clampedIpc}% aplicado a ${ipcModal.padre.nombre} (${hijos.length} tarifas).`);
      setIpcModal({ open: false, padre: null, hijosCount: 0 });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalHijos = (catalogo || []).filter((c) => c.tipo === 'hijo').length;

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={BookOpen}
        title="Catálogo & Tarifas"
        guideKey="catalogo"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
        actions={(
          <>
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-3 h-9 rounded-lg border border-slate-200 dark:border-slate-800">
              <Percent className="w-3.5 h-3.5 text-[#f7931b]" />
              <span className="text-xs font-medium text-slate-500">IPC</span>
              <input type="number" min="0" max="30" step="0.1" value={ipcPct} onChange={(e) => setIpcPct(Math.max(0, Math.min(30, Number(e.target.value) || 0)))} className="w-12 text-xs font-data font-bold bg-transparent outline-none" />
            </div>
            <div className="relative w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar servicio..." className="input-precision w-full pl-8" />
            </div>
            <button onClick={() => setDrawerMode('padre')} className="btn-precision-secondary"><Plus className="w-3.5 h-3.5" /> Categoría</button>
            <button onClick={() => setDrawerMode('hijo')} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Nueva Tarifa</button>
          </>
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Categorías Base" value={padres.length} icon={BookOpen} tone="navy" />
        <ErpStatCard label="Tarifas Activas" value={totalHijos} icon={Percent} tone="orange" />
        <ErpStatCard label="IPC Configurado" value={`${ipcPct}%`} icon={Lock} tone="emerald" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setLineaFiltro('todas')} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${lineaFiltro === 'todas' ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>Todas</button>
        {Object.entries(LINEAS_LABELS).map(([k, lbl]) => (
          <button key={k} onClick={() => setLineaFiltro(k)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${lineaFiltro === k ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>{lbl}</button>
        ))}
      </div>

      <div className="space-y-3">
        {padres.map((p) => {
          const hijos = hijosPorPadre.get(p.id) || [];
          return (
            <div key={p.id} className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-space text-sm font-bold">{p.nombre}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{LINEAS_LABELS[p.lineaNegocio] || p.lineaNegocio}</span>
                  <span className="font-data text-xs font-bold text-[#234c74] dark:text-[#f7931b]">${Number(p.precioBasePadreCOP || 0).toLocaleString('es-CO')}</span>
                </div>
                <button onClick={() => setIpcModal({ open: true, padre: p, hijosCount: hijos.length })} disabled={busy} className="px-3 py-1 rounded-lg bg-[#f7931b]/15 text-[#f7931b] text-xs font-semibold">
                  Aplicar IPC +{ipcPct}%
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {hijos.map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      {h.tarifaCongelada ? <Lock className="w-3.5 h-3.5 text-amber-500" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
                      <span className="font-medium">{h.nombre}</span>
                      <span className="font-data text-slate-400">({h.desviacionPct >= 0 ? `+${h.desviacionPct}` : h.desviacionPct}%)</span>
                    </div>
                    <div className="font-data text-right">
                      <span className="font-bold">${Number(h.precioHijoCOP || 0).toLocaleString('es-CO')}</span>
                      <span className="ml-3 text-[11px] text-slate-400">Costo: ${Number(h.costoBaseEstCOP || 0).toLocaleString('es-CO')}</span>
                    </div>
                  </div>
                ))}
                {hijos.length === 0 && <p className="text-xs text-slate-400 py-1">Sin tarifas asociadas.</p>}
              </div>
            </div>
          );
        })}
        {padres.length === 0 && (
          <ErpEmptyState icon={BookOpen} title="Catálogo vacío" description="Crea una categoría base y sus tarifas de servicio." action={<button onClick={() => setDrawerMode('padre')} className="btn-precision-secondary">+ Nueva Categoría</button>} />
        )}
      </div>

      <ErpDrawer open={drawerMode === 'padre'} onClose={() => setDrawerMode(null)} title="Nueva Categoría Base">
        <form onSubmit={handleSavePadre} className="space-y-3">
          <ErpField label="Línea de Negocio">
            <select value={padreForm.lineaNegocio} onChange={(e) => setPadreForm({ ...padreForm, lineaNegocio: e.target.value })} className="input-precision w-full">
              {Object.entries(LINEAS_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
            </select>
          </ErpField>
          <ErpField label="Nombre" required><input value={padreForm.nombre} onChange={(e) => setPadreForm({ ...padreForm, nombre: e.target.value })} className="input-precision w-full" required /></ErpField>
          <ErpField label="Precio Base (COP)"><input type="number" min="0" value={padreForm.precioBasePadreCOP} onChange={(e) => setPadreForm({ ...padreForm, precioBasePadreCOP: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Categoría</button>
        </form>
      </ErpDrawer>

      <ErpDrawer open={drawerMode === 'hijo'} onClose={() => setDrawerMode(null)} title="Nueva Tarifa de Servicio">
        <form onSubmit={handleSaveHijo} className="space-y-3">
          <ErpField label="Categoría Base" required>
            <select value={hijoForm.padreId} onChange={(e) => handleSelectPadre(e.target.value)} className="input-precision w-full" required>
              <option value="">Seleccionar categoría...</option>
              {(catalogo || []).filter((c) => c.tipo === 'padre').map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </ErpField>
          <ErpField label="Nombre del servicio" required><input value={hijoForm.nombre} onChange={(e) => setHijoForm({ ...hijoForm, nombre: e.target.value })} className="input-precision w-full" required /></ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Modo pricing">
              <select value={hijoForm.modoPricing || 'herencia_pct'} onChange={(e) => setHijoForm({ ...hijoForm, modoPricing: e.target.value })} className="input-precision w-full">
                <option value="herencia_pct">Herencia %</option>
                <option value="fijo">Precio Fijo</option>
              </select>
            </ErpField>
            <ErpField label="Unidad">
              <input value={hijoForm.unidad || 'equipo'} onChange={(e) => setHijoForm({ ...hijoForm, unidad: e.target.value })} className="input-precision w-full" />
            </ErpField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Desviación %"><input type="number" step="0.5" value={hijoForm.desviacionPct} onChange={(e) => { const n = { ...hijoForm, modoPricing: 'herencia_pct', desviacionPct: Number(e.target.value) }; setHijoForm(selectedPadre ? syncHijoDesdeDesviacion(n, selectedPadre) : n); }} className="input-precision w-full font-data" /></ErpField>
            <ErpField label="Precio (COP)"><input type="number" min="0" value={hijoForm.precioHijoCOP} onChange={(e) => { const n = { ...hijoForm, precioHijoCOP: Number(e.target.value) }; setHijoForm(selectedPadre ? syncDesviacionDesdePrecio(n, selectedPadre) : n); }} className="input-precision w-full font-data" /></ErpField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Costo base (COP)"><input type="number" min="0" value={hijoForm.costoBaseEstCOP} onChange={(e) => setHijoForm({ ...hijoForm, costoBaseEstCOP: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
            <ErpField label="Código Siigo"><input value={hijoForm.codigoProductoSiigo} onChange={(e) => setHijoForm({ ...hijoForm, codigoProductoSiigo: e.target.value })} className="input-precision w-full font-data" /></ErpField>
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={hijoForm.tarifaCongelada} onChange={(e) => setHijoForm({ ...hijoForm, tarifaCongelada: e.target.checked })} /> Tarifa congelada (no hereda IPC)</label>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Tarifa</button>
        </form>
      </ErpDrawer>

      <ErpActionModal
        open={ipcModal.open}
        title="Aplicar Reajuste Anual IPC"
        subtitle={ipcModal.padre ? `${ipcModal.padre.nombre} (${ipcModal.hijosCount} tarifas)` : ''}
        confirmLabel={`Aplicar +${ipcPct}%`}
        busy={busy}
        onClose={() => setIpcModal({ open: false, padre: null, hijosCount: 0 })}
        onConfirm={confirmApplyIpc}
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">Las tarifas marcadas como congeladas conservarán su valor actual.</p>
      </ErpActionModal>
    </div>
  );
}
