import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Printer, FileText, Users, Plus } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import { ErpDataTable, ErpDrawer, ErpField, ErpPageHeader, ErpStatCard, ErpStatusBadge, ProcessTooltip } from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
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
  const [sgcDrawer, setSgcDrawer] = useState(false);
  const [sgcForm, setSgcForm] = useState({ codigo: '', titulo: '', versionVigente: '1.0' });
  const [actaCompromisos, setActaCompromisos] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const esGerenteReal = isSuperAdmin || user?.rol === 'mjm_gerente';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const mesYm = today.slice(0, 7);

  useEffect(() => {
    getDocs(collection(db, 'tenants', 'mjm-interno', 'erp_listado_maestro'))
      .then((s) => setDocsSgc(s.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch((err) => setMsg({ type: 'err', text: err?.message || 'Error al cargar listado maestro SGC.' }));
  }, []);

  const kpis = useMemo(() => {
    let sumIngreso = 0;
    let sumEgreso = 0;
    (ordenes || []).forEach((o) => {
      const m = calcularMargenRealOS(o.id, movimientosCaja);
      if (m.ingresoNetoFacturadoCOP > 0) {
        sumIngreso += m.ingresoNetoFacturadoCOP;
        sumEgreso += Number(m.sumEgresosRealesOSCOP || 0);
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
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const ref = doc(collection(db, 'tenants', 'mjm-interno', 'erp_listado_maestro'));
      const payload = { ...sgcForm, estado: 'vigente', updatedAt: nowIso, createdAt: nowIso };
      await setDoc(ref, payload);
      setDocsSgc((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setSgcForm({ codigo: '', titulo: '', versionVigente: '1.0' });
      setSgcDrawer(false);
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveActa = async () => {
    if (!actaCompromisos.trim()) {
      setMsg({ type: 'err', text: 'Escribe los compromisos del acta antes de guardar.' });
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(doc(collection(db, 'tenants', 'mjm-interno', 'erp_actas_reunion')), {
        fecha: today,
        compromisos: actaCompromisos.trim(),
        snapshotKpis: kpis,
        creadoPorUid: user.id,
        createdAt: nowIso,
      });
      setActaCompromisos('');
      setMsg({ type: 'ok', text: 'Acta de Comité guardada.' });
      setTimeout(() => setMsg(null), 4000);
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAusencia = async () => {
    if (!esGerenteReal) return;
    const nextModo = !parametros?.modoAusenciaGerente;
    if (nextModo && (!parametros?.gerenteSuplenteUid || !parametros?.suplenciaHastaEpochMs || parametros.suplenciaHastaEpochMs < Date.now())) {
      setMsg({ type: 'err', text: 'Configura primero el UID suplente y la fecha límite desde Bandeja Gerencia.' });
      return;
    }
    setBusy(true);
    try {
      await saveErpParametros({ modoAusenciaGerente: nextModo });
      setMsg({ type: 'ok', text: `Modo Ausencia: ${nextModo ? 'Activado' : 'Desactivado'}.` });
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
          icon={BarChart3}
          title="Indicadores & SGC"
          guideKey="indicadores"
          badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
          actions={(
            <>
              {esGerenteReal && (
                <button onClick={handleToggleAusencia} disabled={busy} className="btn-precision-secondary">
                  Ausencia: {parametros?.modoAusenciaGerente ? 'ON' : 'OFF'}
                </button>
              )}
              <button onClick={() => setSgcDrawer(true)} className="btn-precision-secondary"><Plus className="w-3.5 h-3.5" /> Documento SGC</button>
              <button onClick={() => window.print()} className="btn-precision-secondary"><Printer className="w-3.5 h-3.5" /> Imprimir Acta</button>
            </>
          )}
        />
      </div>

      {msg && (
        <div className={`px-4 py-2 rounded-lg text-xs font-semibold ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <ErpStatCard label="Órdenes Vencidas" value={kpis.atrasadas} tone={kpis.atrasadas > 0 ? 'rose' : 'emerald'} />
        <ErpStatCard label="Cartera Vencida" value={`$${kpis.cartera.toLocaleString('es-CO')}`} tone="rose" />
        <ErpStatCard label="Saldo Neto Mes" value={`$${Number(kpis.flujo.saldoNetoRealCOP || 0).toLocaleString('es-CO')}`} tone="navy" />
        <ErpStatCard label="Conversión Comercial" value={`${kpis.conv.tasaConversionPct}%`} hint={`Respuesta: ${kpis.conv.tiempoPromedioCotizacionHoras ?? '—'}h`} tone="orange" />
        <ErpStatCard label="Reproceso" value={`${kpis.recl.tasaReprocesoPct}%`} hint={`${kpis.recl.reprocesosMes} órdenes`} tone="amber" />
        <ErpStatCard label="Cycle Time (Prom / P90)" value={`${kpis.ct.promedio ?? '—'}h / ${kpis.ct.p90 ?? '—'}h`} tone="navy" />
        <ErpStatCard label="Margen Real Consolidado" value={kpis.margenRealPromedioPct !== null ? `${kpis.margenRealPromedioPct}%` : 'Sin facturar'} tone="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-2.5">
          <h2 className="font-space text-sm font-bold flex items-center gap-2"><FileText className="w-4 h-4 text-[#f7931b]" /> Listado Maestro SGC</h2>
          <ErpDataTable
            rows={docsSgc}
            emptyIcon={FileText}
            emptyTitle="Sin documentos SGC"
            emptyDescription="Registra procedimientos y formatos vigentes del sistema de gestión."
            columns={[
              { key: 'codigo', label: 'Código', render: (d) => <span className="font-data font-bold">{d.codigo}</span> },
              { key: 'titulo', label: 'Título' },
              { key: 'versionVigente', label: 'Versión', align: 'center', render: (d) => `v${d.versionVigente || d.version}` },
              { key: 'estado', label: 'Estado', render: (d) => <ErpStatusBadge status={d.estado || 'activo'} labelOverride={d.estado || 'Vigente'} /> },
            ]}
          />
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 h-fit">
          <h2 className="font-space text-sm font-bold flex items-center gap-2"><Users className="w-4 h-4 text-[#234c74]" /> Acta de Comité Semanal</h2>
          <textarea value={actaCompromisos} onChange={(e) => setActaCompromisos(e.target.value)} rows={5} placeholder="Compromisos del comité semanal..." className="input-precision w-full h-auto py-2" />
          <button onClick={handleSaveActa} disabled={busy} className="print:hidden w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Acta</button>
        </div>
      </div>

      <ErpDrawer open={sgcDrawer} onClose={() => setSgcDrawer(false)} title="Nuevo Documento SGC">
        <form onSubmit={handleSaveDocSgc} className="space-y-3">
          <ErpField label="Código" required><input value={sgcForm.codigo} onChange={(e) => setSgcForm({ ...sgcForm, codigo: e.target.value })} placeholder="F-MJM-..." className="input-precision w-full font-data" required /></ErpField>
          <ErpField label="Título del documento" required><input value={sgcForm.titulo} onChange={(e) => setSgcForm({ ...sgcForm, titulo: e.target.value })} className="input-precision w-full" required /></ErpField>
          <ErpField label="Versión"><input value={sgcForm.versionVigente} onChange={(e) => setSgcForm({ ...sgcForm, versionVigente: e.target.value })} className="input-precision w-full font-data" /></ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Agregar Documento</button>
        </form>
      </ErpDrawer>
    </div>
  );
}
