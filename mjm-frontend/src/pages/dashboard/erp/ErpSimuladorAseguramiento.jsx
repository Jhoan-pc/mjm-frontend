import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Printer, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { simularAseguramiento5Anios } from '../../../utils/erpSimuladorAseguramiento';

export default function ErpSimuladorAseguramiento() {
  const { user, shadowTenants, allTenants } = useAuthStore();
  const { clientes, parametros } = useErpBootstrap();
  const [tenantId, setTenantId] = useState('');
  const [instruments, setInstruments] = useState([]);
  const [ipcPct, setIpcPct] = useState(5);
  const [palancas, setPalancas] = useState({
    extensionIntervalosPorRiesgo: true,
    verificacionesIntermedias: true,
    consolidacionJornadasInHouse: true,
    reemplazosRCR: true,
  });
  const [msg, setMsg] = useState(null);

  const tenantsDisponibles = useMemo(() => {
    const map = new Map();
    [...(allTenants || []), ...(shadowTenants || [])].forEach((t) => {
      if (t?.id && t.id !== 'mjm-interno') map.set(t.id, t);
    });
    return Array.from(map.values());
  }, [allTenants, shadowTenants]);

  useEffect(() => {
    if (!tenantId) return setInstruments([]);
    getDocs(collection(db, 'tenants', tenantId, 'inventario_metrologico'))
      .then((snap) => setInstruments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch(() => setInstruments([]));
  }, [tenantId]);

  const res = useMemo(
    () =>
      simularAseguramiento5Anios({
        instruments,
        ipcPct,
        palancas,
        simuladorDefaults: parametros?.simuladorDefaults,
      }),
    [instruments, ipcPct, palancas, parametros]
  );

  const handleSave = async () => {
    if (!tenantId) return;
    const nowIso = new Date().toISOString();
    const cli = (clientes || []).find((c) => c.clientTenantId === tenantId);
    await setDoc(doc(collection(db, 'tenants', 'mjm-interno', 'erp_simulaciones_aseguramiento')), {
      clienteId: cli?.id || tenantId,
      clientTenantId: tenantId,
      ipcPct,
      palancas,
      ...res,
      ahorro5AniosCOP: Math.max(0, Number(res.ahorro5AniosCOP) || 0),
      ahorroNeto5AniosCOP: res.ahorro5AniosCOP,
      creadoPorUid: user.id,
      createdAt: nowIso,
    });
    setMsg('Simulación guardada en historial.');
    setTimeout(() => setMsg(null), 4000);
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M9.2 · Simulador Comercial de Ahorro 5 Años</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />
            </div>
            <p className="text-xs text-slate-500">Proyección determinística sobre clones profundos sin alterar Fase 1.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleSave} disabled={!tenantId} className="px-3 py-1.5 rounded-xl bg-[#234c74] text-white text-xs font-bold flex items-center gap-1">
            <Save className="w-3.5 h-3.5" /> Guardar
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Dossier PDF
          </button>
        </div>
      </div>

      {msg && (
        <div className="px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}

      <div className="print:hidden bg-white dark:bg-slate-900 border rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent">
          <option value="">Seleccionar cliente / Shadow Tenant...</option>
          {tenantsDisponibles.map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa} ({t.id})</option>)}
        </select>
        <input type="number" step="0.5" value={ipcPct} onChange={(e) => setIpcPct(Number(e.target.value))} placeholder="IPC % anual" className="px-3 py-2 rounded-xl border bg-transparent" />
        <div className="flex flex-wrap gap-3 items-center">
          {[
            ['extensionIntervalosPorRiesgo', 'Extensión Riesgo'],
            ['verificacionesIntermedias', 'Verif. Intermedias'],
            ['consolidacionJornadasInHouse', 'In-House'],
            ['reemplazosRCR', 'RCR'],
          ].map(([k, lbl]) => (
            <label key={k} className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={palancas[k]} onChange={(e) => setPalancas({ ...palancas, [k]: e.target.checked })} />
              {lbl}
            </label>
          ))}
        </div>
      </div>

      {res.valorReposicionPendienteCount > 0 && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 text-amber-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {res.valorReposicionPendienteCount} equipos sin valor_reposicion definido conservaron sus correctivos proyectados.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[
          { label: 'Escenario A · Actual (5 años)', val: res.escenarioActualCOP, cls: 'text-slate-700 dark:text-slate-200' },
          { label: 'Escenario B · Optimizado', val: res.escenarioOptimizadoCOP, cls: 'text-[#234c74] dark:text-blue-400' },
          { label: 'Escenario C · Acuerdo MJM', val: res.escenarioAcuerdoMjmCOP, cls: 'text-[#f7931b]' },
          { label: `Ahorro Proyectado (${res.ahorroPct}%)`, val: res.ahorro5AniosCOP, cls: 'text-emerald-600' },
        ].map((c) => (
          <div key={c.label} className="bg-white dark:bg-slate-900 border rounded-2xl p-4">
            <p className="text-[11px] font-bold text-slate-500">{c.label}</p>
            <p className={`text-xl font-extrabold mt-1 ${c.cls}`}>${Number(c.val || 0).toLocaleString('es-CO')}</p>
          </div>
        ))}
      </div>

      <div className="print:hidden">
        <ModuleProcessGuide guide={ERP_MODULE_GUIDES['simulador-aseguramiento']} />
      </div>
    </div>
  );
}
