import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Search } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { normalizeSearchText } from '../../../hooks/useErpBootstrap';
import { ErpDataTable, ErpField, ErpPageHeader, ErpStatusBadge, ProcessTooltip } from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';

const ACT_STATUS_LABELS = {
  todo: 'Programada',
  doing: 'En ejecución',
  in_progress: 'En ejecución',
  done: 'Completada',
  overdue: 'Vencida',
};

export default function ErpCronogramaGlobal() {
  const { allTenants, shadowTenants, isSuperAdmin } = useAuthStore();
  const [activities, setActivities] = useState([]);
  const [magnitudesByInst, setMagnitudesByInst] = useState({});
  const [tenantFiltro, setTenantFiltro] = useState('todos');
  const [tipoFiltro, setTipoFiltro] = useState('todos');
  const [magnitudFiltro, setMagnitudFiltro] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState(null);

  const tenantsMap = useMemo(() => {
    const m = new Map();
    m.set('mjm-interno', { id: 'mjm-interno', nombre_empresa: 'MJM Interno (Patrones Propios)' });
    [...(allTenants || []), ...(shadowTenants || [])].forEach((t) => {
      if (t?.id) m.set(t.id, t);
    });
    return m;
  }, [allTenants, shadowTenants]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrMsg(null);
    const load = async () => {
      if (isSuperAdmin && tenantFiltro === 'todos') {
        const q = query(collection(db, 'activities'), orderBy('fechaProgramada', 'asc'), limit(250));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      const targetIds = tenantFiltro !== 'todos'
        ? [tenantFiltro]
        : ['mjm-interno', ...(shadowTenants || []).map((t) => t.id).filter(Boolean)];
      const snaps = await Promise.all(
        targetIds.map((tid) =>
          getDocs(query(collection(db, 'activities'), where('tenantId', '==', tid), orderBy('fechaProgramada', 'asc'), limit(120)))
            .catch(() => ({ docs: [] }))
        )
      );
      return snaps
        .flatMap((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
        .sort((a, b) => String(a.fechaProgramada || '').localeCompare(String(b.fechaProgramada || '')));
    };
    load()
      .then((rows) => { if (active) setActivities(rows); })
      .catch((err) => {
        if (active) {
          setActivities([]);
          setErrMsg(err?.message || 'Error al cargar cronograma.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isSuperAdmin, tenantFiltro, shadowTenants]);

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
      .catch((err) => setErrMsg(err?.message || 'No fue posible consultar magnitudes del cliente.'));
  }, [tenantFiltro]);

  const filtered = useMemo(() => {
    const qNorm = normalizeSearchText(search);
    const mNorm = normalizeSearchText(magnitudFiltro);
    return activities.filter((a) => {
      if (tenantFiltro !== 'todos' && a.tenantId !== tenantFiltro) return false;
      if (tipoFiltro !== 'todos' && a.tipo !== tipoFiltro) return false;
      if (desde && a.fechaProgramada < desde) return false;
      if (hasta && a.fechaProgramada > hasta) return false;
      const mag = tenantFiltro === 'todos' ? '' : (magnitudesByInst[`${a.tenantId}_${a.instrumentId}`] || '');
      if (tenantFiltro !== 'todos' && mNorm && !normalizeSearchText(mag).includes(mNorm)) return false;
      if (!qNorm) return true;
      const tName = tenantsMap.get(a.tenantId)?.nombre_empresa || '';
      return normalizeSearchText(`${a.tenantId} ${tName} ${a.instrumentId} ${a.tipo} ${a.estado}`).includes(qNorm);
    });
  }, [activities, tenantFiltro, tipoFiltro, desde, hasta, magnitudFiltro, magnitudesByInst, search, tenantsMap]);

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={CalendarDays}
        title="Cronograma & Renovaciones"
        guideKey="cronograma-global"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />}
      />

      {errMsg && <div className="px-4 py-2 rounded-lg bg-rose-500/10 text-rose-600 text-xs font-semibold">{errMsg}</div>}

      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <ErpField label="Cliente">
          <select value={tenantFiltro} onChange={(e) => setTenantFiltro(e.target.value)} className="input-precision w-full">
            <option value="todos">Todos los clientes</option>
            {Array.from(tenantsMap.values()).map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa}</option>)}
          </select>
        </ErpField>
        <ErpField label="Tipo de rutina">
          <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} className="input-precision w-full">
            <option value="todos">Todos los tipos</option>
            {['Calibración', 'Verificación', 'Mantenimiento', 'Calificación'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </ErpField>
        <ErpField label="Magnitud"><input value={magnitudFiltro} onChange={(e) => setMagnitudFiltro(e.target.value)} disabled={tenantFiltro === 'todos'} placeholder={tenantFiltro === 'todos' ? 'Elige un cliente primero' : 'Masa, Presión...'} className="input-precision w-full disabled:opacity-50" /></ErpField>
        <ErpField label="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="input-precision w-full" /></ErpField>
        <ErpField label="Hasta"><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="input-precision w-full" /></ErpField>
        <ErpField label="Buscar">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Equipo, cliente..." className="input-precision w-full pl-8" />
          </div>
        </ErpField>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 p-4">Cargando cronograma...</p>
      ) : (
        <ErpDataTable
          rows={filtered}
          emptyIcon={CalendarDays}
          emptyTitle="Sin actividades programadas"
          emptyDescription="Ajusta los filtros de fecha, cliente o tipo para ver actividades."
          columns={[
            { key: 'fechaProgramada', label: 'Fecha', render: (a) => <span className="font-data font-semibold">{a.fechaProgramada}</span> },
            { key: 'tipo', label: 'Rutina' },
            { key: 'cliente', label: 'Cliente', render: (a) => tenantsMap.get(a.tenantId)?.nombre_empresa || a.tenantId },
            { key: 'instrumentId', label: 'Instrumento', render: (a) => <span className="font-data">{a.instrumentId}</span> },
            { key: 'estado', label: 'Estado', render: (a) => <ErpStatusBadge status={a.estado || 'pendiente'} labelOverride={ACT_STATUS_LABELS[a.estado] || a.estado || 'Programada'} /> },
          ]}
        />
      )}
    </div>
  );
}
