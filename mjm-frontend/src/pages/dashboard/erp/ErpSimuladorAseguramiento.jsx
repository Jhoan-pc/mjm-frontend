import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Printer, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import { ErpField, ErpPageHeader, ErpStatCard, ProcessTooltip } from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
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
  const [busy, setBusy] = useState(false);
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
      .catch((err) => {
        setInstruments([]);
        setMsg({ type: 'err', text: err?.message || 'No fue posible cargar equipos del cliente.' });
      });
  }, [tenantId]);

  const res = useMemo(
    () => simularAseguramiento5Anios({ instruments, ipcPct, palancas, simuladorDefaults: parametros?.simuladorDefaults }),
    [instruments, ipcPct, palancas, parametros]
  );

  const handleSave = async () => {
    if (!tenantId) return;
    setBusy(true);
    try {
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
      setMsg({ type: 'ok', text: 'Simulación guardada en historial.' });
      setTimeout(() => setMsg(null), 4000);
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <ErpPageHeader
          icon={Calculator}
          title="Simulador de Ahorro 5 Años"
          guideKey="simulador-aseguramiento"
          badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
          actions={(
            <>
              <button onClick={handleSave} disabled={!tenantId || busy} className="h-9 px-3.5 rounded-lg bg-[#234c74] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50">
                <Save className="w-3.5 h-3.5" /> Guardar
              </button>
              <button onClick={() => window.print()} className="btn-precision-secondary"><Printer className="w-3.5 h-3.5" /> Dossier PDF</button>
            </>
          )}
        />
      </div>

      {msg && (
        <div className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {msg.text}
        </div>
      )}

      <div className="print:hidden bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <ErpField label="Cliente">
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="input-precision w-full">
            <option value="">Seleccionar cliente...</option>
            {tenantsDisponibles.map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa}</option>)}
          </select>
        </ErpField>
        <ErpField label="IPC Anual (%)">
          <input type="number" min="0" max="15" step="0.5" value={ipcPct} onChange={(e) => setIpcPct(Math.max(0, Math.min(15, Number(e.target.value) || 0)))} className="input-precision w-full font-data" />
        </ErpField>
        <div className="flex flex-wrap gap-3 items-center pb-2 text-xs">
          {[
            ['extensionIntervalosPorRiesgo', 'Extensión Riesgo'],
            ['verificacionesIntermedias', 'Verif. Intermedias'],
            ['consolidacionJornadasInHouse', 'In-House'],
            ['reemplazosRCR', 'RCR'],
          ].map(([k, lbl]) => (
            <label key={k} className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={palancas[k]} onChange={(e) => setPalancas({ ...palancas, [k]: e.target.checked })} />
              {lbl}
            </label>
          ))}
        </div>
      </div>

      {res.valorReposicionPendienteCount > 0 && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {res.valorReposicionPendienteCount} equipos sin valor de reposición definido conservaron sus correctivos proyectados.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <ErpStatCard label="Escenario Actual (5 años)" value={`$${Number(res.escenarioActualCOP || 0).toLocaleString('es-CO')}`} tone="slate" />
        <ErpStatCard label="Escenario Optimizado" value={`$${Number(res.escenarioOptimizadoCOP || 0).toLocaleString('es-CO')}`} tone="navy" />
        <ErpStatCard label="Acuerdo MJM" value={`$${Number(res.escenarioAcuerdoMjmCOP || 0).toLocaleString('es-CO')}`} tone="orange" />
        <ErpStatCard label={`Ahorro Proyectado (${res.ahorroPct}%)`} value={`$${Number(res.ahorro5AniosCOP || 0).toLocaleString('es-CO')}`} tone="emerald" />
      </div>
    </div>
  );
}
