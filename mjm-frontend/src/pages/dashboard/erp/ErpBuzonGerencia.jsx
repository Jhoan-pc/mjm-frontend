import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import {
  ErpDataTable,
  ErpDrawer,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { evaluarWatchdogOperativo } from '../../../utils/erpCore';
import { acceptCotizacionAndCreateOS, saveErpParametros, transitionCotizacionRemote } from '../../../services/erpService';

export default function ErpBuzonGerencia() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();
  const {
    parametros,
    ordenes,
    excepciones,
    cotizaciones,
    clientes,
    inventarioLab,
    movimientosInv,
    movimientosCaja,
    proveedores,
    remisiones,
    patronesMjm,
  } = useErpBootstrap();
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [suplenteUid, setSuplenteUid] = useState('');
  const [suplenciaHasta, setSuplenciaHasta] = useState('');
  const [modoAusencia, setModoAusencia] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    setSuplenteUid(parametros?.gerenteSuplenteUid || '');
    setModoAusencia(Boolean(parametros?.modoAusenciaGerente));
    if (Number.isFinite(parametros?.suplenciaHastaEpochMs) && parametros.suplenciaHastaEpochMs > 0) {
      const d = new Date(parametros.suplenciaHastaEpochMs);
      const pad = (n) => String(n).padStart(2, '0');
      setSuplenciaHasta(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    } else {
      setSuplenciaHasta('');
    }
  }, [parametros]);

  const esGerenteReal = isSuperAdmin || user?.rol === 'mjm_gerente';

  const alertas = useMemo(
    () =>
      evaluarWatchdogOperativo(
        {
          ordenes,
          excepciones,
          inventario: inventarioLab,
          movimientosInventario: movimientosInv,
          movimientosCaja,
          proveedores,
          remisiones,
          patrones: patronesMjm,
          lotesSiigoError: false,
        },
        parametros
      ),
    [ordenes, excepciones, inventarioLab, movimientosInv, movimientosCaja, proveedores, remisiones, patronesMjm, parametros]
  );

  const cotizacionesPendientes = useMemo(
    () => (cotizaciones || []).filter(
      (c) =>
        c.estado === 'pendiente_aprobacion' ||
        (c.estado === 'borrador' && (
          ['amarillo_sacrificio', 'rojo_bloqueado'].includes(c.hojaCosteo?.semaforoMargen) ||
          Number(c.descuentoPct || 0) > Number(parametros?.umbralDescuentoSinGerenciaPct ?? 0)
        )) ||
        (c.estado === 'enviada' && Boolean(c.aceptacionDocumentoUrl))
    ),
    [cotizaciones, parametros]
  );

  const handleSaveAusencia = async (e) => {
    e.preventDefault();
    if (!esGerenteReal) return;
    const hastaMs = suplenciaHasta ? Date.parse(suplenciaHasta) : null;
    if (modoAusencia && (!suplenteUid.trim() || !Number.isFinite(hastaMs))) {
      setMsg({ type: 'err', text: 'Para activar el modo ausencia debes indicar el UID suplente y la fecha límite.' });
      return;
    }
    setBusy(true);
    try {
      await saveErpParametros({
        modoAusenciaGerente: modoAusencia,
        gerenteSuplenteUid: modoAusencia ? suplenteUid.trim() : null,
        suplenciaHastaEpochMs: modoAusencia ? hastaMs : null,
      });
      setDrawerOpen(false);
      setMsg({ type: 'ok', text: 'Suplencia y ausencia actualizadas.' });
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleAccionCotizacion = async (cot) => {
    setBusy(true);
    try {
      if (cot.estado === 'enviada' && cot.aceptacionDocumentoUrl) {
        const cli = (clientes || []).find((c) => c.id === cot.clienteId);
        const res = await acceptCotizacionAndCreateOS({
          cotizacion: cot,
          cliente: cli,
          uid: user.id,
          rol: user.rol,
          isSuperAdmin,
          isSuplenteGerenteActivo,
          params: parametros,
        });
        setMsg({ type: 'ok', text: `Cotización ${cot.consecutivo} aceptada y creada ${res.consecutivoOS}.` });
      } else {
        await transitionCotizacionRemote({
          cotizacion: cot,
          destino: 'enviada',
          rol: user.rol,
          uid: user.id,
          isSuperAdmin,
          isSuplenteGerenteActivo,
          params: parametros,
        });
        setMsg({ type: 'ok', text: `Cotización ${cot.consecutivo} aprobada y enviada.` });
      }
    } catch (err) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={BellRing}
        title="Buzón & Aprobaciones"
        guideKey="gerencia"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.margenEstimado} />}
        actions={esGerenteReal ? (
          <button onClick={() => setDrawerOpen(true)} className="btn-precision-secondary">
            <Clock className="w-3.5 h-3.5" /> Modo Ausencia ({modoAusencia ? 'Activo' : 'Inactivo'})
          </button>
        ) : null}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Alertas Activas" value={alertas.length} icon={ShieldAlert} tone={alertas.length > 0 ? 'rose' : 'emerald'} />
        <ErpStatCard label="Cotizaciones por Aprobar" value={cotizacionesPendientes.length} icon={CheckCircle2} tone="orange" />
        <ErpStatCard label="Suplencia" value={modoAusencia ? 'Activa' : 'Normal'} icon={Clock} tone="navy" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.text}
        </div>
      )}

      <div className="space-y-2.5">
        <h2 className="font-space text-sm font-bold">Alertas Operativas</h2>
        <ErpDataTable
          rows={alertas.map((a, idx) => ({ ...a, id: `${a.codigo}-${idx}` }))}
          emptyIcon={ShieldAlert}
          emptyTitle="Sin alertas activas"
          emptyDescription="Toda la operación está dentro de los umbrales normales."
          columns={[
            {
              key: 'severidad',
              label: 'Prioridad',
              render: (a) => (
                <ErpStatusBadge
                  status={a.severidad === 'alta' ? 'vencido' : a.severidad === 'baja' ? 'ok' : 'pendiente'}
                  labelOverride={a.severidad === 'alta' ? 'Alta' : a.severidad === 'baja' ? 'Baja' : 'Media'}
                />
              ),
            },
            { key: 'codigo', label: 'Código', render: (a) => <span className="font-data font-bold">{a.codigo}</span> },
            { key: 'mensaje', label: 'Detalle' },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (a) => {
                const cod = String(a.codigo || '');
                const to = cod.includes('STOCK') || cod.includes('DEMO') || cod.includes('PATRON')
                  ? '/dashboard/erp/laboratorio'
                  : cod.includes('CARTERA') || cod.includes('SIIGO')
                  ? '/dashboard/erp/tesoreria'
                  : '/dashboard/erp/ordenes';
                return <Link to={to} className="text-[#234c74] dark:text-[#f7931b] font-semibold">Abrir módulo</Link>;
              },
            },
          ]}
        />
      </div>

      <div className="space-y-2.5">
        <h2 className="font-space text-sm font-bold">Cotizaciones Pendientes de Aprobación</h2>
        <ErpDataTable
          rows={cotizacionesPendientes}
          emptyIcon={CheckCircle2}
          emptyTitle="Bandeja al día"
          emptyDescription="No hay cotizaciones esperando aprobación de gerencia."
          columns={[
            { key: 'consecutivo', label: 'Oferta', render: (c) => <span className="font-data font-bold">{c.consecutivo} v{c.versionActual}</span> },
            {
              key: 'clienteNombre',
              label: 'Cliente',
              render: (c) => (
                <div>
                  <span className="font-semibold">{c.clienteNombre}</span>
                  <div className="text-[11px] text-slate-500 font-data">
                    Margen {c.margenEstimadoPct ?? 0}% · Desc {c.descuentoPct ?? 0}%
                    {c.aceptacionDocumentoUrl && (
                      <> · <a href={c.aceptacionDocumentoUrl} target="_blank" rel="noreferrer" className="underline text-[#234c74] dark:text-[#f7931b]">Ver OC</a></>
                    )}
                  </div>
                </div>
              ),
            },
            { key: 'estado', label: 'Estado', render: (c) => <ErpStatusBadge status={c.estado} /> },
            { key: 'totalCOP', label: 'Total', align: 'right', render: (c) => `$${Number(c.totalCOP || 0).toLocaleString('es-CO')}` },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (c) => (
                <button onClick={() => handleAccionCotizacion(c)} disabled={busy} className="px-3 py-1 rounded-md bg-[#234c74] text-white text-[11px] font-semibold">
                  {c.estado === 'enviada' ? 'Aceptar y Crear OS' : 'Aprobar y Enviar'}
                </button>
              ),
            },
          ]}
        />
      </div>

      <ErpDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Modo Ausencia & Suplencia">
        <form onSubmit={handleSaveAusencia} className="space-y-3">
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={modoAusencia} onChange={(e) => setModoAusencia(e.target.checked)} />
            Activar Modo Ausencia de Gerencia
          </label>
          <ErpField label="UID del Administrador Suplente">
            <input value={suplenteUid} onChange={(e) => setSuplenteUid(e.target.value)} className="input-precision w-full font-data" />
          </ErpField>
          <ErpField label="Suplencia válida hasta">
            <input type="datetime-local" value={suplenciaHasta} onChange={(e) => setSuplenciaHasta(e.target.value)} className="input-precision w-full" />
          </ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Guardar Configuración</button>
        </form>
      </ErpDrawer>
    </div>
  );
}
