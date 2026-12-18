import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Percent, Lock, Unlock, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { syncDesviacionDesdePrecio, syncHijoDesdeDesviacion } from '../../../utils/erpCore';
import { applyAnnualIpcToPadre, saveServicioHijo, saveServicioPadre } from '../../../services/erpService';

const LINEAS = [
  'calibracion',
  'verificacion',
  'mantenimiento',
  'asesoria_consultoria',
  'planes_aseguramiento',
  'capacitacion',
  'software_saas',
  'suministros_industriales',
];

export default function ErpCatalogo() {
  const { catalogo } = useErpBootstrap();
  const [search, setSearch] = useState('');
  const [lineaFiltro, setLineaFiltro] = useState('todas');
  const [ipcPct, setIpcPct] = useState(5.2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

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

  const selectedPadre = padres.find((p) => p.id === hijoForm.padreId);

  const handleSelectPadre = (padreId) => {
    const p = (catalogo || []).find((c) => c.id === padreId);
    if (!p) return setHijoForm({ ...hijoForm, padreId });
    const synced = syncHijoDesdeDesviacion({ ...hijoForm, padreId }, p);
    setHijoForm({ ...synced, lineaNegocio: p.lineaNegocio });
  };

  const handleDesviacionChange = (val) => {
    const next = { ...hijoForm, modoPricing: 'herencia_pct', desviacionPct: Number(val) };
    setHijoForm(selectedPadre ? syncHijoDesdeDesviacion(next, selectedPadre) : next);
  };

  const handlePrecioHijoChange = (val) => {
    const next = { ...hijoForm, precioHijoCOP: Number(val) };
    setHijoForm(selectedPadre ? syncDesviacionDesdePrecio(next, selectedPadre) : next);
  };

  const handleSavePadre = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveServicioPadre(padreForm);
      setPadreForm({ ...padreForm, nombre: '' });
      notify('ok', 'Servicio Padre guardado.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveHijo = async (e) => {
    e.preventDefault();
    if (!selectedPadre) return notify('err', 'Selecciona un Servicio Padre.');
    setBusy(true);
    try {
      await saveServicioHijo({ ...hijoForm, lineaNegocio: selectedPadre.lineaNegocio });
      setHijoForm({ ...hijoForm, nombre: '', codigoProductoSiigo: '' });
      notify('ok', 'Servicio Hijo agregado al catálogo.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyIpc = async (padre) => {
    const hijos = (catalogo || []).filter((c) => c.tipo === 'hijo' && c.padreId === padre.id);
    if (!window.confirm(`¿Aplicar incremento IPC +${ipcPct}% a "${padre.nombre}" (${hijos.length} hijos)? Los congelados se respetan.`)) return;
    setBusy(true);
    try {
      await applyAnnualIpcToPadre(padre, hijos, ipcPct);
      notify('ok', `IPC +${ipcPct}% aplicado sobre ${padre.nombre}.`);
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
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">M2.0 · Catálogo Maestro Padre → Hijo</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />
            </div>
            <p className="text-xs text-slate-500">8 líneas de negocio, herencia de tarifas y reajuste anual por IPC.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Percent className="w-3.5 h-3.5 text-[#f7931b]" />
            <span className="text-[11px] font-bold">IPC %</span>
            <input type="number" step="0.1" value={ipcPct} onChange={(e) => setIpcPct(Number(e.target.value))} className="w-14 text-xs font-bold bg-transparent outline-none" />
          </div>
          <div className="relative w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar servicio..." className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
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
        <div className="space-y-4">
          <form onSubmit={handleSavePadre} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><Plus className="w-4 h-4 text-[#f7931b]" /> Nuevo Servicio Padre</h2>
            <select value={padreForm.lineaNegocio} onChange={(e) => setPadreForm({ ...padreForm, lineaNegocio: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
              {LINEAS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <input value={padreForm.nombre} onChange={(e) => setPadreForm({ ...padreForm, nombre: e.target.value })} placeholder="Nombre servicio padre" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
            <input type="number" min="0" value={padreForm.precioBasePadreCOP} onChange={(e) => setPadreForm({ ...padreForm, precioBasePadreCOP: Number(e.target.value) })} placeholder="Precio base COP" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Crear Padre</button>
          </form>

          <form onSubmit={handleSaveHijo} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><Plus className="w-4 h-4 text-[#234c74]" /> Nuevo Servicio Hijo</h2>
            <select value={hijoForm.padreId} onChange={(e) => handleSelectPadre(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required>
              <option value="">Seleccionar Padre...</option>
              {(catalogo || []).filter((c) => c.tipo === 'padre').map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.lineaNegocio})</option>)}
            </select>
            <input value={hijoForm.nombre} onChange={(e) => setHijoForm({ ...hijoForm, nombre: e.target.value })} placeholder="Nombre servicio hijo" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.5" value={hijoForm.desviacionPct} onChange={(e) => handleDesviacionChange(e.target.value)} placeholder="Desviación %" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input type="number" min="0" value={hijoForm.precioHijoCOP} onChange={(e) => handlePrecioHijoChange(e.target.value)} placeholder="Precio Hijo COP" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="0" value={hijoForm.costoBaseEstCOP} onChange={(e) => setHijoForm({ ...hijoForm, costoBaseEstCOP: Number(e.target.value) })} placeholder="Costo base COP" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input value={hijoForm.codigoProductoSiigo} onChange={(e) => setHijoForm({ ...hijoForm, codigoProductoSiigo: e.target.value })} placeholder="Código Siigo" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={hijoForm.tarifaCongelada} onChange={(e) => setHijoForm({ ...hijoForm, tarifaCongelada: e.target.checked })} />
              Tarifa congelada (no hereda IPC)
            </label>
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Agregar Hijo</button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setLineaFiltro('todas')} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${lineaFiltro === 'todas' ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900 border'}`}>Todas</button>
            {LINEAS.map((l) => (
              <button key={l} onClick={() => setLineaFiltro(l)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${lineaFiltro === l ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900 border'}`}>{l}</button>
            ))}
          </div>

          {padres.map((p) => {
            const hijos = hijosPorPadre.get(p.id) || [];
            return (
              <div key={p.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-extrabold">{p.nombre}</span>
                    <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{p.lineaNegocio}</span>
                    <span className="ml-2 text-xs font-bold text-[#234c74] dark:text-[#f7931b]">${Number(p.precioBasePadreCOP || 0).toLocaleString('es-CO')}</span>
                  </div>
                  <button onClick={() => handleApplyIpc(p)} disabled={busy} className="px-3 py-1 rounded-lg bg-[#f7931b]/15 text-[#f7931b] text-[11px] font-bold">
                    Aplicar IPC +{ipcPct}%
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {hijos.map((h) => (
                    <div key={h.id} className="py-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        {h.tarifaCongelada ? <Lock className="w-3.5 h-3.5 text-amber-500" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
                        <span className="font-bold">{h.nombre}</span>
                        <span className="text-slate-400">({h.desviacionPct >= 0 ? `+${h.desviacionPct}` : h.desviacionPct}%)</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold">${Number(h.precioHijoCOP || 0).toLocaleString('es-CO')}</span>
                        <span className="ml-2 text-[11px] text-slate-400">Costo: ${Number(h.costoBaseEstCOP || 0).toLocaleString('es-CO')}</span>
                      </div>
                    </div>
                  ))}
                  {hijos.length === 0 && <p className="text-[11px] text-slate-400 py-1">Sin servicios hijos.</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.catalogo} />
    </div>
  );
}
