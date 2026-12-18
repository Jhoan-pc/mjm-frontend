import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Search } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { normalizeSearchText } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';

export default function ErpCronogramaGlobal() {
  const { allTenants, shadowTenants } = useAuthStore();
  const [activities, setActivities] = useState([]);
  const [magnitudesByInst, setMagnitudesByInst] = useState({});
  const [tenantFiltro, setTenantFiltro] = useState('todos');
  const [tipoFiltro, setTipoFiltro] = useState('todos');
  const [magnitudFiltro, setMagnitudFiltro] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const tenantsMap = useMemo(() => {
    const m = new Map();
    [...(allTenants || []), ...(shadowTenants || [])].forEach((t) => {
      if (t?.id) m.set(t.id, t);
    });
    return m;
  }, [allTenants, shadowTenants]);

  useEffect(() => {
    const q = query(collection(db, 'activities'), orderBy('fechaProgramada', 'asc'), limit(250));
    getDocs(q)
      .then((snap) => setActivities(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch(() => setActivities([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (tenantFiltro === 'todos') return;
    getDocs(collection(db, 'tenants', tenantFiltro, 'inventario_metrologico'))
      .then((snap) => {
        const next = {};
        snap.docs.forEach((d) => {
          const mag = d.data()?.magnitud || '';
          if (mag) next[`${tenantFiltro}_${d.id}`] = mag;
        });
        setMagnitudesByInst((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {});
  }, [tenantFiltro]);

  const filtered = useMemo(() => {
    const qNorm = normalizeSearchText(search);
    const mNorm = normalizeSearchText(magnitudFiltro);
    return activities.filter((a) => {
      if (tenantFiltro !== 'todos' && a.tenantId !== tenantFiltro) return false;
      if (tipoFiltro !== 'todos' && a.tipo !== tipoFiltro) return false;
      if (desde && a.fechaProgramada < desde) return false;
      if (hasta && a.fechaProgramada > hasta) return false;
      const mag = magnitudesByInst[`${a.tenantId}_${a.instrumentId}`] || '';
      if (mNorm && !normalizeSearchText(mag).includes(mNorm)) return false;
      if (!qNorm) return true;
      const tName = tenantsMap.get(a.tenantId)?.nombre_empresa || '';
      return normalizeSearchText(`${a.tenantId} ${tName} ${a.instrumentId} ${a.tipo} ${a.estado}`).includes(qNorm);
    });
  }, [activities, tenantFiltro, tipoFiltro, desde, hasta, magnitudFiltro, magnitudesByInst, search, tenantsMap]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M8 · Cronograma Global & Postventa</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />
            </div>
            <p className="text-xs text-slate-500">Vista consolidada cross-tenant filtrable por cliente, magnitud, tipo de rutina y fechas.</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
        <select value={tenantFiltro} onChange={(e) => setTenantFiltro(e.target.value)} className="px-3 py-1.5 rounded-xl border bg-transparent">
          <option value="todos">Todos los clientes</option>
          {Array.from(tenantsMap.values()).map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa}</option>)}
        </select>
        <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} className="px-3 py-1.5 rounded-xl border bg-transparent">
          <option value="todos">Todos los tipos</option>
          {['Calibración', 'Verificación', 'Mantenimiento', 'Calificación'].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input value={magnitudFiltro} onChange={(e) => setMagnitudFiltro(e.target.value)} placeholder="Magnitud (Masa...)" className="px-3 py-1.5 rounded-xl border bg-transparent" />
        <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="px-3 py-1.5 rounded-xl border bg-transparent" />
        <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="px-3 py-1.5 rounded-xl border bg-transparent" />
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="w-full pl-8 pr-3 py-1.5 rounded-xl border bg-transparent" />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2 text-xs">
        {loading && <p className="text-slate-500">Cargando cronograma agregado...</p>}
        {!loading && filtered.map((a) => (
          <div key={a.id} className="p-3 rounded-xl border flex flex-wrap justify-between gap-2">
            <span><b>{a.fechaProgramada}</b> · {a.tipo} · Cliente: <b>{tenantsMap.get(a.tenantId)?.nombre_empresa || a.tenantId}</b> · Equipo: {a.instrumentId}</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold">{a.estado || 'Programada'}</span>
          </div>
        ))}
        {!loading && filtered.length === 0 && <p className="text-slate-500">Sin actividades programadas para el filtro actual.</p>}
      </div>

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES['cronograma-global']} />
    </div>
  );
}
