import React, { useMemo, useRef, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, RotateCcw, FileCheck2, Eraser } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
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
import { legalizarOrdenSinCotizacionTx, transitionOrdenServicioRemote } from '../../../services/erpService';

function SignaturePad({ onChange }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const start = (e) => {
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const move = (e) => {
    if (!drawingRef.current) return;
    hasStrokeRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getPos(e);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#234c74';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const end = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    onChange(hasStrokeRef.current ? canvasRef.current.toDataURL('image/png') : '');
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    hasStrokeRef.current = false;
    onChange('');
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Firma digital del Director Técnico</span>
        <button type="button" onClick={clear} className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1">
          <Eraser className="w-3 h-3" /> Limpiar firma
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={420}
        height={110}
        onMouseDown={start}
        onMouseMove={move}
        onMouseUp={end}
        onMouseLeave={end}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
        className="w-full h-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white cursor-crosshair touch-none"
      />
    </div>
  );
}

export default function ErpLiberacion() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const { ordenes, equiposOs, patronesMjm, cotizaciones } = useErpBootstrap();
  const [selectedPatrones, setSelectedPatrones] = useState({});
  const [firmaDataUrl, setFirmaDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [reabrirModal, setReabrirModal] = useState({ open: false, os: null });
  const [ocModal, setOcModal] = useState({ open: false, os: null, cotizacionId: '', ordenCompraCliente: '' });

  const pendientes = useMemo(() => (ordenes || []).filter((o) => o.estado === '4_pendiente_liberacion'), [ordenes]);
  const liberadas = useMemo(() => (ordenes || []).filter((o) => ['5_liberada', '6_entregada_cerrada'].includes(o.estado)), [ordenes]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const togglePatron = (osId, patronId) => {
    setSelectedPatrones((prev) => {
      const cur = prev[osId] || [];
      return { ...prev, [osId]: cur.includes(patronId) ? cur.filter((x) => x !== patronId) : [...cur, patronId] };
    });
  };

  const handleLiberar = async (os) => {
    if (!firmaDataUrl || !firmaDataUrl.startsWith('data:image/png;base64,')) {
      return notify('err', 'Debes trazar tu firma digital en el recuadro antes de liberar la orden.');
    }
    const patronesIds = selectedPatrones[os.id] ?? os.patronesMjmIds ?? [];
    setBusy(true);
    try {
      const eqs = (equiposOs || []).filter((e) => e.osId === os.id);
      await transitionOrdenServicioRemote({
        os: { ...os, patronesMjmIds: patronesIds },
        destino: '5_liberada',
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        contexto: { equipos: eqs, patrones: patronesMjm, firmaCanvasDataUrl: firmaDataUrl },
      });
      notify('ok', `${os.consecutivoOS} liberada y sellada.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmReabrir = async () => {
    if (!reabrirModal.os) return;
    setBusy(true);
    try {
      await transitionOrdenServicioRemote({
        os: reabrirModal.os,
        destino: '3_en_ejecucion',
        rol: user.rol,
        uid: user.id,
        isSuperAdmin,
        isSuplenteGerenteActivo,
      });
      notify('ok', `${reabrirModal.os.consecutivoOS} reabierta para reproceso.`);
      setReabrirModal({ open: false, os: null });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmLegalizarOC = async () => {
    if (!ocModal.os) return;
    setBusy(true);
    try {
      await legalizarOrdenSinCotizacionTx({
        osId: ocModal.os.id,
        cotizacionId: ocModal.cotizacionId,
        ordenCompraCliente: ocModal.ordenCompraCliente,
      });
      notify('ok', `Orden de Compra legalizada para ${ocModal.os.consecutivoOS}.`);
      setOcModal({ open: false, os: null, cotizacionId: '', ordenCompraCliente: '' });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={ShieldCheck}
        title="Liberación Técnica"
        guideKey="liberacion"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.patronPropioVigente} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <SignaturePad onChange={setFirmaDataUrl} />
        </div>
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ErpStatCard label="Pendientes de Liberar" value={pendientes.length} icon={ShieldCheck} tone="amber" />
          <ErpStatCard label="Liberadas / Entregadas" value={liberadas.length} icon={FileCheck2} tone="emerald" />
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="space-y-2.5">
        <h2 className="font-space text-sm font-bold">Pendientes de Liberación ({pendientes.length})</h2>
        {pendientes.map((os) => {
          const sel = selectedPatrones[os.id] ?? os.patronesMjmIds ?? [];
          return (
            <div key={os.id} className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-data text-sm font-bold text-[#234c74] dark:text-[#f7931b]">{os.consecutivoOS}</span>
                  <span className="font-semibold">{os.clienteNombre}</span>
                  <ErpStatusBadge status={os.estado} />
                </div>
                <div className="flex gap-2">
                  {os.pendienteLegalizacionOC && (
                    <button onClick={() => setOcModal({ open: true, os, cotizacionId: '', ordenCompraCliente: '' })} className="btn-precision-secondary h-8">
                      Legalizar OC
                    </button>
                  )}
                  {!os.pendienteLegalizacionOC && (
                    <button onClick={() => handleLiberar(os)} disabled={busy} className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">
                      Firmar y Liberar
                    </button>
                  )}
                </div>
              </div>
              {['calibracion', 'verificacion'].includes(os.lineaNegocio) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="font-semibold text-slate-500">Patrones utilizados:</span>
                  {patronesMjm.length === 0 && (
                    <span className="text-amber-600 font-medium">Sin patrones propios registrados en MJM Interno</span>
                  )}
                  {patronesMjm.map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <input type="checkbox" checked={sel.includes(p.id)} onChange={() => togglePatron(os.id, p.id)} />
                      <span>{p.nombre || p.codigo || p.id}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {pendientes.length === 0 && <p className="text-xs text-slate-500">No hay órdenes pendientes de liberación.</p>}
      </div>

      <div className="space-y-2.5 pt-2">
        <h2 className="font-space text-sm font-bold">Órdenes Liberadas y Entregadas</h2>
        <ErpDataTable
          rows={liberadas}
          emptyIcon={ShieldCheck}
          emptyTitle="Sin órdenes liberadas"
          emptyDescription="Las órdenes liberadas aparecerán aquí."
          columns={[
            { key: 'consecutivoOS', label: 'Orden', render: (o) => <span className="font-data font-bold text-[#234c74] dark:text-[#f7931b]">{o.consecutivoOS}</span> },
            { key: 'clienteNombre', label: 'Cliente', render: (o) => <span className="font-semibold">{o.clienteNombre}</span> },
            { key: 'estado', label: 'Estado', render: (o) => <ErpStatusBadge status={o.estado} /> },
            { key: 'reprocesosCount', label: 'Reprocesos', align: 'center', render: (o) => o.reprocesosCount || 0 },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (o) => (
                <button onClick={() => setReabrirModal({ open: true, os: o })} disabled={busy} className="px-2.5 py-1 rounded-md bg-rose-500/10 text-rose-600 font-semibold inline-flex items-center gap-1 text-[11px]">
                  <RotateCcw className="w-3 h-3" /> Reabrir por Reclamación
                </button>
              ),
            },
          ]}
        />
      </div>

      <ErpActionModal
        open={reabrirModal.open}
        title="Reabrir Orden por Reclamación"
        subtitle={reabrirModal.os ? `${reabrirModal.os.consecutivoOS} · ${reabrirModal.os.clienteNombre}` : ''}
        confirmLabel="Confirmar Reapertura"
        tone="danger"
        busy={busy}
        onClose={() => setReabrirModal({ open: false, os: null })}
        onConfirm={confirmReabrir}
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">Se reiniciarán la firma de liberación y los datos de entrega para enviar la orden de nuevo a ejecución.</p>
      </ErpActionModal>

      <ErpActionModal
        open={ocModal.open}
        title="Legalizar Orden de Compra"
        subtitle={ocModal.os ? `${ocModal.os.consecutivoOS} · ${ocModal.os.clienteNombre}` : ''}
        confirmLabel="Legalizar OC"
        busy={busy}
        onClose={() => setOcModal({ open: false, os: null, cotizacionId: '', ordenCompraCliente: '' })}
        onConfirm={confirmLegalizarOC}
      >
        <ErpField label="Cotización vinculada" required>
          <select value={ocModal.cotizacionId} onChange={(e) => setOcModal((p) => ({ ...p, cotizacionId: e.target.value }))} className="input-precision w-full">
            <option value="">Seleccionar cotización...</option>
            {(cotizaciones || [])
              .filter((c) => (!ocModal.os?.clienteId || c.clienteId === ocModal.os.clienteId) && ['aceptada', 'enviada'].includes(c.estado))
              .map((c) => <option key={c.id} value={c.id}>{c.consecutivo} · {c.clienteNombre}</option>)}
          </select>
        </ErpField>
        <ErpField label="Número Orden de Compra del cliente" required>
          <input value={ocModal.ordenCompraCliente} onChange={(e) => setOcModal((p) => ({ ...p, ordenCompraCliente: e.target.value }))} placeholder="Ej. OC-450012" className="input-precision w-full font-data" />
        </ErpField>
      </ErpActionModal>
    </div>
  );
}
