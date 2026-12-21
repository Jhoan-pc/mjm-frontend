import React, { useMemo, useState } from 'react';
import { Landmark, Download, Plus, CheckCircle2, AlertTriangle, DollarSign, Wallet, Receipt } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import {
  ErpActionModal,
  ErpDataTable,
  ErpDrawer,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
import {
  SIIGO_FACTURA_VENTA_HEADERS,
  buildSiigoFacturaVentaFilas,
  cajaProyectadaVsReal,
  carteraVencidaCOP,
  calcularMargenRealOS,
  generarLotesSiigo,
} from '../../../utils/erpCore';
import {
  exportarLoteSiigoTx,
  registrarMovimientoCaja,
  registrarNotaCreditoMovimiento,
  registrarRecaudoMovimiento,
} from '../../../services/erpService';

const TIPO_MOV_LABELS = {
  egreso_gasto_fijo: 'Gasto fijo',
  obligacion_tributaria: 'Obligación tributaria',
  egreso_costo_os: 'Costo directo de orden',
  egreso_imprevisto_reproceso: 'Imprevisto / Reproceso',
  ingreso_factura: 'Ingreso por factura',
};

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

export default function ErpTesoreria() {
  const { user } = useAuthStore();
  const { movimientosCaja, ordenes, clientes, proveedores, hitosOs, gastosCampo, lotesSiigo, parametros } = useErpBootstrap();
  const [tab, setTab] = useState('caja');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [movDrawerOpen, setMovDrawerOpen] = useState(false);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const [movForm, setMovForm] = useState({
    tipo: 'egreso_gasto_fijo',
    concepto: '',
    osId: '',
    montoEsperadoCOP: 0,
    baseGravableExIvaCOP: 0,
    ivaMovimientoCOP: 0,
    montoPagadoCOP: 0,
    fechaEsperada: today,
  });
  const [recaudoModal, setRecaudoModal] = useState({ open: false, mov: null, monto: 0, factura: '' });
  const [ncModal, setNcModal] = useState({ open: false, mov: null, valor: 0, numero: 'NC-001' });

  const monthStart = `${today.slice(0, 7)}-01`;
  const flujo = useMemo(() => cajaProyectadaVsReal(movimientosCaja, monthStart, today), [movimientosCaja, monthStart, today]);
  const cartera = useMemo(() => carteraVencidaCOP(movimientosCaja), [movimientosCaja]);

  const siigoColById = useMemo(() => {
    const m = new Map();
    (clientes || []).forEach((c) => m.set(c.id, 'erp_clientes'));
    (proveedores || []).forEach((p) => m.set(p.id, 'erp_proveedores'));
    (ordenes || []).forEach((o) => m.set(o.id, 'erp_ordenes_servicio'));
    (hitosOs || []).forEach((h) => m.set(h.id, 'erp_hitos_os'));
    (gastosCampo || []).forEach((g) => m.set(g.id, 'erp_gastos_campo'));
    return m;
  }, [clientes, proveedores, ordenes, hitosOs, gastosCampo]);

  const siigoPreview = useMemo(() => {
    const cliDocs = (clientes || []).map((c) => ({ ...c, filas: [[c.nit, c.razonSocial, c.direccionFacturacion, c.correoFacturacion, c.responsabilidadFiscal]] }));
    const provDocs = (proveedores || []).map((p) => ({ ...p, nitProveedor: p.nit, filas: [[p.nit, p.razonSocial, '', '', '']] }));
    const clientesById = new Map((clientes || []).map((c) => [c.id, c]));
    let consecutivoSeq = Number(parametros?.siigoUltimoConsecutivoFactura || 1114);
    const osDocs = (ordenes || []).map((o) => {
      consecutivoSeq += 1;
      const numFac = o.siigoFacturaNum ? String(o.siigoFacturaNum).replace(/\D+/g, '') : String(consecutivoSeq);
      return { ...o, filas: buildSiigoFacturaVentaFilas({ doc: o, cliente: clientesById.get(o.clienteId) || null, params: parametros || {}, consecutivoNum: numFac, esHito: false }) };
    });
    const hitosDocs = (hitosOs || []).map((h) => {
      consecutivoSeq += 1;
      return { ...h, filas: buildSiigoFacturaVentaFilas({ doc: h, cliente: clientesById.get(h.clienteId) || null, params: parametros || {}, consecutivoNum: String(consecutivoSeq), esHito: true }) };
    });
    const gastoDocs = (gastosCampo || []).map((g) => ({ ...g, filas: [[g.fechaGasto, g.categoria, g.descripcion, g.montoCOP, g.consecutivoOS]] }));
    return generarLotesSiigo({ clientes: cliDocs, proveedores: provDocs, ordenes: osDocs, hitos: hitosDocs, gastos: gastoDocs });
  }, [clientes, proveedores, ordenes, hitosOs, gastosCampo, parametros]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const confirmRecaudo = async () => {
    if (!recaudoModal.mov || Number(recaudoModal.monto) <= 0) return notify('err', 'Ingresa un valor válido.');
    setBusy(true);
    try {
      await registrarRecaudoMovimiento(recaudoModal.mov, Number(recaudoModal.monto), recaudoModal.factura.trim());
      notify('ok', 'Recaudo aplicado.');
      setRecaudoModal({ open: false, mov: null, monto: 0, factura: '' });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmNotaCredito = async () => {
    if (!ncModal.mov || !ncModal.numero.trim()) return notify('err', 'Completa el consecutivo de la Nota Crédito.');
    setBusy(true);
    try {
      await registrarNotaCreditoMovimiento(ncModal.mov, Number(ncModal.valor), ncModal.numero.trim());
      notify('ok', 'Nota Crédito aplicada.');
      setNcModal({ open: false, mov: null, valor: 0, numero: 'NC-001' });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportSiigo = async (tipoArchivo, lote, headers) => {
    if (!lote) return;
    setBusy(true);
    try {
      const documentosRefs = lote.documentos.map((id) => ({
        id,
        colName: siigoColById.get(id) || (tipoArchivo === 'terceros' ? 'erp_clientes' : tipoArchivo === 'gastos_comprobante' ? 'erp_gastos_campo' : 'erp_ordenes_servicio'),
      }));
      const docSet = new Set(lote.documentos);
      let baseGravableExIvaCOP = 0;
      let ivaCOP = 0;
      let totalCOP = 0;
      (ordenes || []).filter((o) => docSet.has(o.id)).forEach((o) => {
        baseGravableExIvaCOP += Number(o.baseNetaOSCOP) || 0;
        ivaCOP += Number(o.ivaOSCOP) || 0;
        totalCOP += Number(o.totalOSCOP) || 0;
      });
      (hitosOs || []).filter((h) => docSet.has(h.id)).forEach((h) => {
        const m = Number(h.montoHitoCOP) || 0;
        baseGravableExIvaCOP += m;
        totalCOP += m;
      });
      (gastosCampo || []).filter((g) => docSet.has(g.id)).forEach((g) => {
        totalCOP += Number(g.montoCOP) || 0;
      });
      const loteId = await exportarLoteSiigoTx({
        tipoArchivo,
        documentosRefs,
        filas: lote.filas,
        totalCOP,
        baseGravableExIvaCOP,
        ivaCOP,
        uid: user.id,
      });
      downloadCsv(`siigo_${tipoArchivo}_${loteId}.csv`, headers, lote.filas);
      notify('ok', `Lote ${loteId} exportado (${lote.totalFilas} filas).`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const margenRows = useMemo(
    () => (ordenes || []).map((o) => ({ ...o, mr: calcularMargenRealOS(o.id, movimientosCaja) })),
    [ordenes, movimientosCaja]
  );

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={Landmark}
        title="Tesorería & Cartera"
        guideKey="tesoreria"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />}
        actions={(
          <button onClick={() => setMovDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Nuevo Movimiento
          </button>
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Ingresos Reales (Mes)" value={`$${flujo.ingresosRealesCOP.toLocaleString('es-CO')}`} icon={Wallet} tone="emerald" />
        <ErpStatCard label="Cartera Vencida" value={`$${cartera.toLocaleString('es-CO')}`} icon={AlertTriangle} tone="rose" />
        <ErpStatCard label="Lotes Exportados Siigo" value={lotesSiigo.length} icon={Receipt} tone="navy" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'caja', label: `Movimientos de Caja (${movimientosCaja.length})` },
          { id: 'margen', label: `Margen Real por Orden (${ordenes.length})` },
          { id: 'siigo', label: 'Exportación a Siigo' },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${tab === t.id ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'caja' && (
        <ErpDataTable
          rows={movimientosCaja}
          emptyIcon={Wallet}
          emptyTitle="Sin movimientos registrados"
          emptyDescription="Registra ingresos, gastos fijos u obligaciones tributarias para controlar el flujo de caja."
          emptyAction={<button onClick={() => setMovDrawerOpen(true)} className="btn-precision-secondary">+ Nuevo Movimiento</button>}
          columns={[
            { key: 'concepto', label: 'Concepto', render: (m) => <span className="font-semibold">{m.concepto || TIPO_MOV_LABELS[m.tipo] || m.tipo}</span> },
            { key: 'tipo', label: 'Tipo', render: (m) => TIPO_MOV_LABELS[m.tipo] || m.tipo },
            { key: 'estado', label: 'Estado', render: (m) => <ErpStatusBadge status={m.estado} /> },
            { key: 'montoEsperadoCOP', label: 'Esperado', align: 'right', render: (m) => `$${Number(m.montoEsperadoCOP || 0).toLocaleString('es-CO')}` },
            { key: 'saldoPendienteCOP', label: 'Saldo Pendiente', align: 'right', render: (m) => <span className="font-bold">${Number(m.saldoPendienteCOP || 0).toLocaleString('es-CO')}</span> },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (m) => (
                <div className="flex justify-end gap-1.5">
                  {m.saldoPendienteCOP > 0 && (
                    <button onClick={() => setRecaudoModal({ open: true, mov: m, monto: m.saldoPendienteCOP || 0, factura: m.siigoFacturaNum || '' })} disabled={busy} className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      <DollarSign className="w-3 h-3" /> Recaudo
                    </button>
                  )}
                  {m.tipo === 'ingreso_factura' && (
                    <button onClick={() => setNcModal({ open: true, mov: m, valor: 0, numero: 'NC-001' })} disabled={busy} className="btn-precision-secondary h-7 px-2 text-[11px]">Nota Crédito</button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'margen' && (
        <ErpDataTable
          rows={margenRows}
          emptyIcon={Landmark}
          emptyTitle="Sin órdenes para calcular margen"
          emptyDescription="Cuando existan órdenes de servicio facturadas verás aquí su margen neto real."
          columns={[
            { key: 'consecutivoOS', label: 'Orden', render: (o) => <span className="font-data font-bold text-[#234c74] dark:text-[#f7931b]">{o.consecutivoOS}</span> },
            { key: 'clienteNombre', label: 'Cliente', render: (o) => <span className="font-semibold">{o.clienteNombre}</span> },
            { key: 'ingreso', label: 'Ingreso Neto', align: 'right', render: (o) => `$${o.mr.ingresoNetoFacturadoCOP.toLocaleString('es-CO')}` },
            { key: 'egresos', label: 'Egresos Reales', align: 'right', render: (o) => `$${Number(o.mr.sumEgresosRealesOSCOP || 0).toLocaleString('es-CO')}` },
            { key: 'margen', label: 'Margen Real', align: 'right', render: (o) => <span className="font-bold">{o.mr.margenRealOSPct !== null ? `${o.mr.margenRealOSPct}%` : 'Sin facturar'}</span> },
          ]}
        />
      )}

      {tab === 'siigo' && (
        <div className="space-y-3">
          {[
            { key: 'facturas_venta', label: 'Facturas de Venta (Formato Oficial Siigo Nube · 32 columnas)', res: siigoPreview.facturas_venta, headers: SIIGO_FACTURA_VENTA_HEADERS },
            { key: 'terceros', label: 'Catálogo de Terceros (Clientes y Proveedores)', res: siigoPreview.terceros, headers: ['NIT', 'Razón Social', 'Dirección', 'Correo', 'Responsabilidad'] },
            { key: 'gastos_comprobante', label: 'Comprobantes de Gastos', res: siigoPreview.gastos_comprobante, headers: ['Fecha', 'Categoría', 'Descripción', 'Valor', 'OS'] },
          ].map((sec) => (
            <div key={sec.key} className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-space font-bold text-slate-900 dark:text-slate-100">{sec.label} · {sec.res.lotes?.length || 0} lotes</span>
                {sec.res.error && <span className="text-rose-600 font-semibold">{sec.res.error}</span>}
              </div>
              {(sec.res.lotes || []).map((lote, i) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                  <span className="font-data">Lote #{i + 1} · {lote.documentos.length} documentos · {lote.totalFilas} filas</span>
                  <button onClick={() => handleExportSiigo(sec.key, lote, sec.headers)} disabled={busy} className="px-3 py-1.5 rounded-lg bg-[#234c74] text-white font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> Descargar CSV
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <ErpDrawer open={movDrawerOpen} onClose={() => setMovDrawerOpen(false)} title="Nuevo Movimiento" subtitle="Registra un ingreso o egreso en caja">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            registrarMovimientoCaja(
              {
                ...movForm,
                osId: movForm.osId || null,
                baseGravableExIvaCOP: Number(movForm.baseGravableExIvaCOP) || Number(movForm.montoEsperadoCOP) || 0,
                ivaMovimientoCOP: Number(movForm.ivaMovimientoCOP) || 0,
              },
              user.id
            )
              .then(() => {
                setMovDrawerOpen(false);
                setMovForm({ tipo: 'egreso_gasto_fijo', concepto: '', osId: '', montoEsperadoCOP: 0, baseGravableExIvaCOP: 0, ivaMovimientoCOP: 0, montoPagadoCOP: 0, fechaEsperada: today });
                notify('ok', 'Movimiento registrado.');
              })
              .catch((err) => notify('err', err.message))
              .finally(() => setBusy(false));
          }}
          className="space-y-3"
        >
          <ErpField label="Tipo de movimiento" required>
            <select value={movForm.tipo} onChange={(e) => setMovForm({ ...movForm, tipo: e.target.value })} className="input-precision w-full">
              {Object.entries(TIPO_MOV_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
            </select>
          </ErpField>
          <ErpField label="Orden de Servicio (opcional)">
            <select value={movForm.osId} onChange={(e) => setMovForm({ ...movForm, osId: e.target.value })} className="input-precision w-full">
              <option value="">Sin OS asociada</option>
              {(ordenes || []).map((o) => <option key={o.id} value={o.id}>{o.consecutivoOS} · {o.clienteNombre}</option>)}
            </select>
          </ErpField>
          <ErpField label="Concepto" required><input value={movForm.concepto} onChange={(e) => setMovForm({ ...movForm, concepto: e.target.value })} className="input-precision w-full" required /></ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Monto total (COP)" required><input type="number" min="1" value={movForm.montoEsperadoCOP} onChange={(e) => setMovForm({ ...movForm, montoEsperadoCOP: Number(e.target.value) })} className="input-precision w-full font-data" required /></ErpField>
            <ErpField label="Base gravable sin IVA"><input type="number" min="0" value={movForm.baseGravableExIvaCOP} onChange={(e) => setMovForm({ ...movForm, baseGravableExIvaCOP: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="IVA (COP)"><input type="number" min="0" value={movForm.ivaMovimientoCOP} onChange={(e) => setMovForm({ ...movForm, ivaMovimientoCOP: Number(e.target.value) })} className="input-precision w-full font-data" /></ErpField>
            <ErpField label="Fecha esperada"><input type="date" value={movForm.fechaEsperada} onChange={(e) => setMovForm({ ...movForm, fechaEsperada: e.target.value })} className="input-precision w-full" /></ErpField>
          </div>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Registrar Movimiento</button>
        </form>
      </ErpDrawer>

      <ErpActionModal
        open={recaudoModal.open}
        title="Registrar Recaudo"
        subtitle={recaudoModal.mov ? `Pendiente: $${Number(recaudoModal.mov.saldoPendienteCOP || 0).toLocaleString('es-CO')}` : ''}
        confirmLabel="Aplicar Recaudo"
        busy={busy}
        onClose={() => setRecaudoModal({ open: false, mov: null, monto: 0, factura: '' })}
        onConfirm={confirmRecaudo}
      >
        <ErpField label="Valor abonado (COP)" required><input type="number" min="1" value={recaudoModal.monto} onChange={(e) => setRecaudoModal((p) => ({ ...p, monto: Number(e.target.value) }))} className="input-precision w-full font-data" /></ErpField>
        <ErpField label="Número factura Siigo (opcional)"><input value={recaudoModal.factura} onChange={(e) => setRecaudoModal((p) => ({ ...p, factura: e.target.value }))} className="input-precision w-full font-data" /></ErpField>
      </ErpActionModal>

      <ErpActionModal
        open={ncModal.open}
        title="Aplicar Nota Crédito"
        subtitle={ncModal.mov ? `Base gravable máx: $${Number(ncModal.mov.baseGravableExIvaCOP || 0).toLocaleString('es-CO')}` : ''}
        confirmLabel="Aplicar Nota Crédito"
        busy={busy}
        onClose={() => setNcModal({ open: false, mov: null, valor: 0, numero: 'NC-001' })}
        onConfirm={confirmNotaCredito}
      >
        <ErpField label="Base ex-IVA (COP)" required><input type="number" min="0" value={ncModal.valor} onChange={(e) => setNcModal((p) => ({ ...p, valor: Number(e.target.value) }))} className="input-precision w-full font-data" /></ErpField>
        <ErpField label="Consecutivo Nota Crédito Siigo" required><input value={ncModal.numero} onChange={(e) => setNcModal((p) => ({ ...p, numero: e.target.value }))} className="input-precision w-full font-data" /></ErpField>
      </ErpActionModal>
    </div>
  );
}
