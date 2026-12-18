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
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { isOsAtrasada } from '../../../utils/erpCore';
import {
  createExcepcionErp,
  resolveExcepcionErp,
  transitionOrdenServicioRemote,
  updateOsFields,
} from '../../../services/erpService';

const ESTADOS = [
  '1_apertura',
  '2_programada',
  '3_en_ejecucion',
  '4_pendiente_liberacion',
  '5_liberada',
  '6_entregada_cerrada',
  'bloqueada_excepcion',
];

export default function ErpOrdenes() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, equiposOs, excepciones, proveedores, patronesMjm } = useErpBootstrap();
  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const qNorm = normalizeSearchText(search);
  const esDir = isSuperAdmin || user?.rol === 'mjm_gerente' || (user?.rol === 'mjm_admin' && isSuplenteGerenteActivo);
  const esMando = esDir || user?.rol === 'mjm_admin';

  const filteredOs = useMemo(() => {
    return (ordenes || []).filter((o) => {
      if (estadoFiltro !== 'todos' && o.estado !== estadoFiltro) return false;
      if (!qNorm) return true;
      return normalizeSearchText(`${o.consecutivoOS} ${o.clienteNombre} ${o.lineaNegocio} ${o.estado}`).includes(qNorm);
    });
  }, [ordenes, estadoFiltro, qNorm]);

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
          ...extraCtx,
        },
      });
      notify('ok', `${os.consecutivoOS} movida a ${destino}.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBlockExcepcion = async (os) => {
    const codigo = window.prompt('Código de excepción (EX-01..EX-05):', 'EX-01');
    if (!codigo) return;
    const desc = window.prompt('Motivo del bloqueo:');
    if (!desc?.trim()) return;
    setBusy(true);
    try {
      await createExcepcionErp({ osId: os.id, consecutivoOS: os.consecutivoOS, codigo, descripcion: desc }, user.id);
      await handleMove(os, 'bloqueada_excepcion', { motivoBloqueo: `${codigo}: ${desc}` });
    } finally {
      setBusy(false);
    }
  };

  const handleUnblock = async (os) => {
    const openEx = (excepciones || []).find((e) => e.osId === os.id && e.estado !== 'resuelta');
    setBusy(true);
    try {
      if (openEx) await resolveExcepcionErp(openEx.id, user.id, 'Resuelta desde tablero M3');
      await handleMove(os, os.estadoPrevio, { excepcionResuelta: true });
    } finally {
      setBusy(false);
    }
  };

  const copyEstadoLink = (os) => {
    if (!os.tokenPublicoEstado) return notify('err', 'Esta OS no tiene token público generado.');
    navigator.clipboard?.writeText(`${window.location.origin}/estado/${os.tokenPublicoEstado}`);
    notify('ok', `Enlace /estado de ${os.consecutivoOS} copiado.`);
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M3 · Órdenes de Servicio & Excepciones</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />
            </div>
            <p className="text-xs text-slate-500">Flujo FSM con descargo de mantenimiento, pausas SLA EX-01..05 y candado contra pago.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1">
            <Printer className="w-3.5 h-3.5" /> Imprimir
          </button>
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar OS, cliente..." className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
          </div>
        </div>
      </div>

      {msg && (
        <div className={`print:hidden px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="print:hidden flex flex-wrap gap-1.5">
        <button onClick={() => setEstadoFiltro('todos')} className={`px-3 py-1 rounded-xl text-xs font-bold border ${estadoFiltro === 'todos' ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900'}`}>
          Todas ({ordenes.length})
        </button>
        {ESTADOS.map((est) => (
          <button key={est} onClick={() => setEstadoFiltro(est)} className={`px-3 py-1 rounded-xl text-xs font-bold border ${estadoFiltro === est ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900'}`}>
            {est}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filteredOs.map((os) => {
          const atrasada = isOsAtrasada(os);
          const eqCount = (equiposOs || []).filter((e) => e.osId === os.id).length;
          return (
            <div key={os.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-[#234c74] dark:text-[#f7931b]">{os.consecutivoOS}</span>
                  <span className="text-sm font-bold">{os.clienteNombre}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{os.estado}</span>
                  {atrasada && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600">SLA Vencido</span>}
                  {os.requierePagoPrevioEntrega && os.estadoPago !== 'pagado_total' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600">Contra Pago</span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Línea: {os.lineaNegocio} · Compromiso: {os.fechaCompromiso} · Equipos: {eqCount} · Total: ${Number(os.totalOSCOP || 0).toLocaleString('es-CO')}
                </p>
              </div>

              <div className="print:hidden flex flex-wrap gap-1.5">
                {os.estado === '1_apertura' && esMando && (
                  <button onClick={() => handleMove(os, '2_programada')} disabled={busy} className="px-2.5 py-1 rounded-lg bg-[#234c74] text-white text-[11px] font-bold">
                    Programar
                  </button>
                )}
                {os.estado === '2_programada' && (
                  <>
                    {os.lineaNegocio === 'mantenimiento' && !os.descargoMantenimientoFirmado && (esDir || user?.rol === 'mjm_asistente') && (
                      <button
                        onClick={async () => {
                          try {
                            await updateOsFields(os.id, { descargoMantenimientoFirmado: true });
                            notify('ok', `Descargo firmado en ${os.consecutivoOS}.`);
                          } catch (err) {
                            notify('err', err.message);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold"
                      >
                        Firmar Descargo
                      </button>
                    )}
                    <button onClick={() => handleMove(os, '3_en_ejecucion')} disabled={busy} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1">
                      <Play className="w-3 h-3" /> Ejecutar
                    </button>
                  </>
                )}
                {os.estado === '3_en_ejecucion' && (
                  <button onClick={() => handleMove(os, '4_pendiente_liberacion')} disabled={busy} className="px-2.5 py-1 rounded-lg bg-[#f7931b] text-white text-[11px] font-bold">
                    Enviar a Liberación
                  </button>
                )}
                {os.estado === '5_liberada' && (
                  <button onClick={() => handleMove(os, '6_entregada_cerrada')} disabled={busy} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1">
                    <Truck className="w-3 h-3" /> Entregar
                  </button>
                )}
                {['2_programada', '3_en_ejecucion', '4_pendiente_liberacion'].includes(os.estado) && (
                  <button onClick={() => handleBlockExcepcion(os)} disabled={busy} className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 text-[11px] font-bold flex items-center gap-1">
                    <AlertOctagon className="w-3 h-3" /> Excepción
                  </button>
                )}
                {os.estado === 'bloqueada_excepcion' && esDir && (
                  <button onClick={() => handleUnblock(os)} disabled={busy} className="px-2.5 py-1 rounded-lg bg-[#234c74] text-white text-[11px] font-bold">
                    Resolver & Reanudar
                  </button>
                )}
                <button onClick={() => copyEstadoLink(os)} className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1">
                  <Copy className="w-3 h-3" /> /estado
                </button>
              </div>
            </div>
          );
        })}
        {filteredOs.length === 0 && <p className="text-xs text-slate-500 p-4">Sin órdenes de servicio para mostrar.</p>}
      </div>

      <div className="print:hidden">
        <ModuleProcessGuide guide={ERP_MODULE_GUIDES.ordenes} />
      </div>
    </div>
  );
}
