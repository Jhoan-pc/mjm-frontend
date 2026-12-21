import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Search,
  Play,
  CheckCircle2,
  AlertOctagon,
  Printer,
  Copy,
  AlertTriangle,
  Truck,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import {
  ErpActionModal,
  ErpDataTable,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { isOsAtrasada } from '../../../utils/erpCore';
import {
  blockExcepcionAndMoveTx,
  resolveExcepcionAndUnblockTx,
  transitionOrdenServicioRemote,
  updateOsFields,
} from '../../../services/erpService';

const ESTADOS = [
  { id: '1_apertura', label: 'Apertura' },
  { id: '2_programada', label: 'Programada' },
  { id: '3_en_ejecucion', label: 'En ejecución' },
  { id: '4_pendiente_liberacion', label: 'Por liberar' },
  { id: '5_liberada', label: 'Liberada' },
  { id: '6_entregada_cerrada', label: 'Entregada' },
  { id: 'bloqueada_excepcion', label: 'En pausa' },
];

export default function ErpOrdenes() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, equiposOs, excepciones, proveedores, patronesMjm } = useErpBootstrap();
  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [exModal, setExModal] = useState({ open: false, os: null, codigo: 'EX-01', motivo: '' });

  const qNorm = normalizeSearchText(search);
  const esDir = isSuperAdmin || user?.rol === 'mjm_gerente' || (user?.rol === 'mjm_admin' && isSuplenteGerenteActivo);
  const esMando = esDir || user?.rol === 'mjm_admin';
  const esSoloLectura = user?.rol === 'mjm_contadora';
  const puedeEjecutar = !esSoloLectura && (esMando || ['mjm_asistente', 'mjm_apoyo'].includes(user?.rol));
  const puedeEntregar = !esSoloLectura && (esMando || user?.rol === 'mjm_asistente');

  const filteredOs = useMemo(() => {
    return (ordenes || []).filter((o) => {
      if (estadoFiltro !== 'todos' && o.estado !== estadoFiltro) return false;
      if (!qNorm) return true;
      return normalizeSearchText(`${o.consecutivoOS} ${o.clienteNombre} ${o.lineaNegocio} ${o.estado}`).includes(qNorm);
    });
  }, [ordenes, estadoFiltro, qNorm]);

  const kpis = useMemo(() => {
    const atrasadas = (ordenes || []).filter((o) => isOsAtrasada(o)).length;
    const bloqueadas = (ordenes || []).filter((o) => o.estado === 'bloqueada_excepcion').length;
    return { total: (ordenes || []).length, atrasadas, bloqueadas };
  }, [ordenes]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const handleMove = async (os, destino, extraCtx = {}) => {
    setBusy(true);
    try {
      const eqs = (equiposOs || []).filter((e) => e.osId === os.id);
      const prov = os.proveedorId ? (proveedores || []).find((p) => p.id === os.proveedorId) : null;
      await transitionOrdenServicioRemote({
        os,
        destino,
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        contexto: {
          equipos: eqs,
          proveedor: prov,
          patrones: patronesMjm,
          competenciasMagnitudes: user?.competenciasMagnitudes || [],
          magnitudRequerida: os.magnitudPrincipal || user?.competenciasMagnitudes?.[0] || 'Masa',
          ...extraCtx,
        },
      });
      notify('ok', `${os.consecutivoOS} actualizada.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmBlockExcepcion = async () => {
    if (!exModal.os || !exModal.motivo.trim()) return notify('err', 'Debes indicar el motivo.');
    setBusy(true);
    try {
      await blockExcepcionAndMoveTx({
        os: exModal.os,
        codigo: exModal.codigo,
        descripcion: exModal.motivo.trim(),
        uid: user.id,
        rol: user.rol,
        isSuperAdmin,
        isSuplenteGerenteActivo,
      });
      notify('ok', `${exModal.os.consecutivoOS} pausada por excepción.`);
      setExModal({ open: false, os: null, codigo: 'EX-01', motivo: '' });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUnblock = async (os) => {
    const openEx = (excepciones || []).find((e) => e.osId === os.id && ['abierta', 'pendiente'].includes(e.estado));
    setBusy(true);
    try {
      await resolveExcepcionAndUnblockTx({
        os,
        exId: openEx?.id || null,
        uid: user.id,
        rol: user.rol,
        isSuperAdmin,
        isSuplenteGerenteActivo,
      });
      notify('ok', `${os.consecutivoOS} reanudada.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const copyEstadoLink = (os) => {
    if (!os.tokenPublicoEstado) return notify('err', 'Esta orden aún no tiene enlace público.');
    navigator.clipboard?.writeText(`${window.location.origin}/estado/${os.tokenPublicoEstado}`);
    notify('ok', `Enlace público de ${os.consecutivoOS} copiado.`);
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <ErpPageHeader
          icon={ClipboardList}
          title="Órdenes de Servicio"
          guideKey="ordenes"
          badge={<ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />}
          actions={(
            <>
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar orden, cliente..." className="input-precision w-full pl-8" />
              </div>
              <button onClick={() => window.print()} className="btn-precision-secondary"><Printer className="w-3.5 h-3.5" /> Imprimir</button>
            </>
          )}
        />
      </div>

      <div className="print:hidden grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Órdenes Activas" value={kpis.total} icon={ClipboardList} tone="navy" />
        <ErpStatCard label="Vencidas por Plazo" value={kpis.atrasadas} icon={Clock} tone="rose" />
        <ErpStatCard label="En Pausa / Novedad" value={kpis.bloqueadas} icon={ShieldAlert} tone="amber" />
      </div>

      {msg && (
        <div className={`print:hidden px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="print:hidden flex flex-wrap gap-1.5">
        <button onClick={() => setEstadoFiltro('todos')} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${estadoFiltro === 'todos' ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
          Todas ({ordenes.length})
        </button>
        {ESTADOS.map((est) => (
          <button key={est.id} onClick={() => setEstadoFiltro(est.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${estadoFiltro === est.id ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
            {est.label}
          </button>
        ))}
      </div>

      <ErpDataTable
        rows={filteredOs}
        emptyIcon={ClipboardList}
        emptyTitle="Sin órdenes de servicio"
        emptyDescription="Las órdenes se generan automáticamente al aprobar una cotización en Comercial."
        columns={[
          { key: 'consecutivoOS', label: 'Orden', render: (os) => <span className="font-data font-bold text-[#234c74] dark:text-[#f7931b]">{os.consecutivoOS}</span> },
          { key: 'clienteNombre', label: 'Cliente', render: (os) => <span className="font-semibold">{os.clienteNombre}</span> },
          {
            key: 'estado',
            label: 'Estado',
            render: (os) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <ErpStatusBadge status={os.estado} />
                {isOsAtrasada(os) && <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600">Vencida</span>}
                {os.requierePagoPrevioEntrega && os.estadoPago !== 'pagado_total' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600">Contra Pago</span>
                )}
              </div>
            ),
          },
          { key: 'fechaCompromiso', label: 'Compromiso', render: (os) => <span className="font-data text-slate-500">{os.fechaCompromiso || '—'}</span> },
          { key: 'equipos', label: 'Equipos', align: 'center', render: (os) => <span className="font-data">{(equiposOs || []).filter((e) => e.osId === os.id).length}</span> },
          { key: 'totalOSCOP', label: 'Total', align: 'right', render: (os) => `$${Number(os.totalOSCOP || 0).toLocaleString('es-CO')}` },
          {
            key: 'acciones',
            label: '',
            align: 'right',
            render: (os) => (
              <div className="print:hidden flex justify-end flex-wrap gap-1">
                {os.estado === '1_apertura' && esMando && (
                  <button onClick={() => handleMove(os, '2_programada')} disabled={busy} className="px-2.5 py-1 rounded-md bg-[#234c74] text-white text-[11px] font-semibold">Programar</button>
                )}
                {os.estado === '2_programada' && (
                  <>
                    {os.lineaNegocio === 'mantenimiento' && !os.descargoMantenimientoFirmado && (esDir || user?.rol === 'mjm_asistente') && (
                      <button onClick={() => updateOsFields(os.id, { descargoMantenimientoFirmado: true }).then(() => notify('ok', 'Descargo firmado.')).catch((err) => notify('err', err.message))} className="btn-precision-secondary h-7 px-2 text-[11px]">Descargo</button>
                    )}
                    {puedeEjecutar && <button onClick={() => handleMove(os, '3_en_ejecucion')} disabled={busy} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"><Play className="w-3 h-3" /> Ejecutar</button>}
                  </>
                )}
                {os.estado === '3_en_ejecucion' && puedeEjecutar && (
                  <button onClick={() => handleMove(os, '4_pendiente_liberacion')} disabled={busy} className="px-2.5 py-1 rounded-md bg-[#f7931b] text-zinc-950 text-[11px] font-semibold">A Liberación</button>
                )}
                {os.estado === '5_liberada' && puedeEntregar && (
                  <button onClick={() => handleMove(os, '6_entregada_cerrada')} disabled={busy} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"><Truck className="w-3 h-3" /> Entregar</button>
                )}
                {['2_programada', '3_en_ejecucion', '4_pendiente_liberacion'].includes(os.estado) && puedeEjecutar && (
                  <button onClick={() => setExModal({ open: true, os, codigo: 'EX-01', motivo: '' })} disabled={busy} className="px-2 py-1 rounded-md bg-rose-500/10 text-rose-600 text-[11px] font-semibold inline-flex items-center gap-1"><AlertOctagon className="w-3 h-3" /> Pausa</button>
                )}
                {os.estado === 'bloqueada_excepcion' && esDir && (
                  <button onClick={() => handleUnblock(os)} disabled={busy} className="px-2.5 py-1 rounded-md bg-[#234c74] text-white text-[11px] font-semibold">Reanudar</button>
                )}
                <button onClick={() => copyEstadoLink(os)} className="btn-precision-secondary h-7 px-2 text-[11px]" title="Copiar enlace de seguimiento"><Copy className="w-3 h-3" /></button>
              </div>
            ),
          },
        ]}
      />

      <ErpActionModal
        open={exModal.open}
        title="Registrar Novedad y Pausar Orden"
        subtitle={exModal.os ? `${exModal.os.consecutivoOS} · ${exModal.os.clienteNombre}` : ''}
        confirmLabel="Pausar Orden"
        tone="danger"
        busy={busy}
        onClose={() => setExModal({ open: false, os: null, codigo: 'EX-01', motivo: '' })}
        onConfirm={confirmBlockExcepcion}
      >
        <ErpField label="Tipo de Novedad" required>
          <select value={exModal.codigo} onChange={(e) => setExModal((p) => ({ ...p, codigo: e.target.value }))} className="input-precision w-full">
            <option value="EX-01">Urgencia / Reprogramación</option>
            <option value="EX-02">Subcontratación externa</option>
            <option value="EX-03">Equipo no conforme / Daño</option>
            <option value="EX-04">Reclamación cliente</option>
            <option value="EX-05">Cambio de alcance</option>
          </select>
        </ErpField>
        <ErpField label="Motivo" required>
          <textarea rows={3} value={exModal.motivo} onChange={(e) => setExModal((p) => ({ ...p, motivo: e.target.value }))} className="input-precision w-full h-auto py-2" />
        </ErpField>
      </ErpActionModal>
    </div>
  );
}
