import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Printer, FileText, Users } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import {
  cajaProyectadaVsReal,
  calcularCycleTimeNeto,
  calcularMargenRealOS,
  carteraVencidaCOP,
  conversionYTiempoRespuesta,
  osAtrasadasCount,
  reclamacionesYReprocesos,
} from '../../../utils/erpCore';
import { saveErpParametros } from '../../../services/erpService';

export default function ErpIndicadores() {
  const { user, isSuperAdmin } = useAuthStore();
  const { ordenes, movimientosCaja, oportunidades, cotizaciones, excepciones, parametros } = useErpBootstrap();
  const [docsSgc, setDocsSgc] = useState([]);
  const [sgcForm, setSgcForm] = useState({ codigo: '', titulo: '', versionVigente: '1.0' });
  const [actaCompromisos, setActaCompromisos] = useState('');
  const [msg, setMsg] = useState(null);

  const esGerenteReal = isSuperAdmin || user?.rol === 'mjm_gerente';
  const today = new Date().toISOString().slice(0, 10);
  const mesYm = today.slice(0, 7);

  useEffect(() => {
    getDocs(collection(db, 'tenants', 'mjm-interno', 'erp_listado_maestro'))
      .then((s) => setDocsSgc(s.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch(() => {});
  }, []);

  const kpis = useMemo(() => {
    let sumIngreso = 0;
    let sumEgreso = 0;
    (ordenes || []).forEach((o) => {
      const m = calcularMargenRealOS(o.id, movimientosCaja);
      if (m.ingresoNetoFacturadoCOP > 0) {
        sumIngreso += m.ingresoNetoFacturadoCOP;
        sumEgreso += m.egresosRealesCOP;
      }
    });
    const margenRealPromedioPct = sumIngreso > 0 ? Math.round(((sumIngreso - sumEgreso) / sumIngreso) * 10000) / 100 : null;

    return {
      atrasadas: osAtrasadasCount(ordenes),
      cartera: carteraVencidaCOP(movimientosCaja),
      flujo: cajaProyectadaVsReal(movimientosCaja, `${mesYm}-01`, today),
      conv: conversionYTiempoRespuesta(oportunidades, cotizaciones, mesYm),
      recl: reclamacionesYReprocesos(excepciones, ordenes, mesYm),
      ct: calcularCycleTimeNeto(ordenes),
      margenRealPromedioPct,
    };
  }, [ordenes, movimientosCaja, oportunidades, cotizaciones, excepciones, mesYm, today]);

  const handleSaveDocSgc = async (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const ref = doc(collection(db, 'tenants', 'mjm-interno', 'erp_listado_maestro'));
    const payload = { ...sgcForm, estado: 'vigente', updatedAt: nowIso, createdAt: nowIso };
    await setDoc(ref, payload);
    setDocsSgc((prev) => [{ id: ref.id, ...payload }, ...prev]);
    setSgcForm({ codigo: '', titulo: '', versionVigente: '1.0' });
  };

  const handleSaveActa = async () => {
    const nowIso = new Date().toISOString();
    await setDoc(doc(collection(db, 'tenants', 'mjm-interno', 'erp_actas_reunion')), {
      fecha: today,
      compromisos: actaCompromisos,
      snapshotKpis: kpis,
      creadoPorUid: user.id,
      createdAt: nowIso,
    });
    setMsg('Acta de Comité L/V guardada.');
    setTimeout(() => setMsg(null), 4000);
  };

  const handleToggleAusencia = async () => {
    if (!esGerenteReal) return;
    await saveErpParametros({ modoAusenciaGerente: !parametros?.modoAusenciaGerente });
    setMsg(`Modo Ausencia Gerente: ${!parametros?.modoAusenciaGerente ? 'Activado' : 'Desactivado'}.`);
    setTimeout(() => setMsg(null), 4000);
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M9 · Indicadores de Dirección, SGC & Actas L/V</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />
            </div>
            <p className="text-xs text-slate-500">5 KPIs del manual, Margen Real Consolidado, Cycle Time P90, SGC y Modo Reunión.</p>
          </div>
        </div>
        <div className="flex gap-2">
          {esGerenteReal && (
            <button onClick={handleToggleAusencia} className="px-3 py-1.5 rounded-xl border text-xs font-bold">
              Ausencia: {parametros?.modoAusenciaGerente ? 'ON' : 'OFF'}
            </button>
          )}
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Imprimir Acta
          </button>
        </div>
      </div>

      {msg && <div className="px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 text-xs font-bold">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: '1. OS Atrasadas', val: String(kpis.atrasadas) },
          { label: '2. Cartera Vencida', val: `$${kpis.cartera.toLocaleString('es-CO')}` },
          { label: '3. Saldo Neto Real Mes', val: `$${Number(kpis.flujo.saldoNetoRealCOP || 0).toLocaleString('es-CO')}` },
          { label: '4. Conversión Comercial', val: `${kpis.conv.tasaConversionPct}% (${kpis.conv.tiempoPromedioCotizacionHoras ?? '—'}h)` },
          { label: '5. Reproceso EX-04', val: `${kpis.recl.tasaReprocesoPct}% (${kpis.recl.reprocesosMes} OS)` },
          { label: 'Cycle Time (Prom / P90)', val: `${kpis.ct.promedio ?? '—'}h / ${kpis.ct.p90 ?? '—'}h` },
          { label: 'Margen Real Consolidado', val: kpis.margenRealPromedioPct !== null ? `${kpis.margenRealPromedioPct}%` : 'Sin facturar' },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 border rounded-2xl p-4">
            <p className="text-[11px] font-bold text-slate-500">{k.label}</p>
            <p className="text-lg font-extrabold text-[#234c74] dark:text-[#f7931b] mt-1">{k.val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-2"><FileText className="w-4 h-4 text-[#f7931b]" /> Listado Maestro SGC</h2>
          <form onSubmit={handleSaveDocSgc} className="print:hidden grid grid-cols-3 gap-2 text-xs">
            <input value={sgcForm.codigo} onChange={(e) => setSgcForm({ ...sgcForm, codigo: e.target.value })} placeholder="Código (F-MJM-...)" className="px-2.5 py-1.5 rounded-lg border bg-transparent" required />
            <input value={sgcForm.titulo} onChange={(e) => setSgcForm({ ...sgcForm, titulo: e.target.value })} placeholder="Título documento" className="px-2.5 py-1.5 rounded-lg border bg-transparent" required />
            <button className="px-3 py-1.5 rounded-lg bg-[#234c74] text-white font-bold">Agregar</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {docsSgc.map((d) => (
              <div key={d.id} className="p-2 rounded-lg border flex justify-between">
                <span><b>{d.codigo}</b> · {d.titulo}</span>
                <span className="text-slate-500">v{d.versionVigente || d.version} · {d.estado}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-2"><Users className="w-4 h-4 text-[#234c74]" /> Modo Reunión (Acta Lunes / Viernes)</h2>
          <textarea value={actaCompromisos} onChange={(e) => setActaCompromisos(e.target.value)} rows={4} placeholder="Compromisos del comité semanal..." className="w-full p-3 text-xs rounded-xl border bg-transparent" />
          <button onClick={handleSaveActa} className="print:hidden px-4 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Guardar Acta</button>
        </div>
      </div>

      <div className="print:hidden">
        <ModuleProcessGuide guide={ERP_MODULE_GUIDES.indicadores} />
      </div>
    </div>
  );
}
