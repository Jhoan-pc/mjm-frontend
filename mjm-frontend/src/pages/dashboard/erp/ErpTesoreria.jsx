import React, { useMemo, useState } from 'react';
import { Landmark, Download, Plus, CheckCircle2, AlertTriangle, DollarSign } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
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
  const [movForm, setMovForm] = useState({ tipo: 'egreso_gasto_fijo', concepto: '', montoEsperadoCOP: 0, montoPagadoCOP: 0, fechaEsperada: new Date().toISOString().slice(0, 10) });

  const today = new Date().toISOString().slice(0, 10);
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
    const cliDocs = (clientes || []).map((c) => ({
      ...c,
      filas: [[c.nit, c.razonSocial, c.direccionFacturacion, c.correoFacturacion, c.responsabilidadFiscal]],
    }));
    const provDocs = (proveedores || []).map((p) => ({
      ...p,
      nitProveedor: p.nit,
      filas: [[p.nit, p.razonSocial, '', '', '']],
    }));
    const clientesById = new Map((clientes || []).map((c) => [c.id, c]));
    let consecutivoSeq = Number(parametros?.siigoUltimoConsecutivoFactura || 1114);
    const osDocs = (ordenes || []).map((o) => {
      consecutivoSeq += 1;
      const numFac = o.siigoFacturaNum ? String(o.siigoFacturaNum).replace(/\D+/g, '') : String(consecutivoSeq);
      return {
        ...o,
        filas: buildSiigoFacturaVentaFilas({
          doc: o,
          cliente: clientesById.get(o.clienteId) || null,
          params: parametros || {},
          consecutivoNum: numFac,
          esHito: false,
        }),
      };
    });
    const hitosDocs = (hitosOs || []).map((h) => {
      consecutivoSeq += 1;
      return {
        ...h,
        filas: buildSiigoFacturaVentaFilas({
          doc: h,
          cliente: clientesById.get(h.clienteId) || null,
          params: parametros || {},
          consecutivoNum: String(consecutivoSeq),
          esHito: true,
        }),
      };
    });
    const gastoDocs = (gastosCampo || []).map((g) => ({
      ...g,
      filas: [[g.fechaGasto, g.categoria, g.descripcion, g.montoCOP, g.consecutivoOS]],
    }));
    return generarLotesSiigo({ clientes: cliDocs, proveedores: provDocs, ordenes: osDocs, hitos: hitosDocs, gastos: gastoDocs });
  }, [clientes, proveedores, ordenes, hitosOs, gastosCampo, parametros]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const handleRecaudo = async (m) => {
    const val = window.prompt(`Abono COP (pendiente $${Number(m.saldoPendienteCOP || 0).toLocaleString('es-CO')}):`, String(m.saldoPendienteCOP || 0));
    if (!val) return;
    const fac = window.prompt('Número factura Siigo (opcional):', m.siigoFacturaNum || '') || '';
    setBusy(true);
    try {
      await registrarRecaudoMovimiento(m, Number(val), fac);
      notify('ok', 'Recaudo aplicado y estado de pago actualizado.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleNotaCredito = async (m) => {
    const val = window.prompt(`Base ex-IVA Nota Crédito (máx $${Number(m.baseGravableExIvaCOP || 0).toLocaleString('es-CO')}):`, '0');
    if (!val) return;
    const num = window.prompt('Consecutivo Nota Crédito Siigo:', 'NC-001');
    if (!num) return;
    setBusy(true);
    try {
      await registrarNotaCreditoMovimiento(m, Number(val), num);
      notify('ok', 'Nota Crédito ex-IVA aplicada.');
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
      const loteId = await exportarLoteSiigoTx({
        tipoArchivo,
        documentosRefs,
        filas: lote.filas,
        uid: user.id,
      });
      downloadCsv(`siigo_${tipoArchivo}_${loteId}.csv`, headers, lote.filas);
      notify('ok', `Lote ${loteId} sellado (${lote.totalFilas} filas) y CSV descargado.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">M7 & M7.2 · Tesorería, Margen Real & Lotes Siigo</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.candadoContraPago} />
            </div>
            <p className="text-xs text-slate-500">Flujo proyectado vs. real, recaudos, Notas Crédito ex-IVA y exportación idempotente a Siigo.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 font-bold">
            Ingresos Reales Mes: ${flujo.ingresosRealesCOP.toLocaleString('es-CO')}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 font-bold">
            Cartera Vencida: ${cartera.toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'caja', label: `Caja & Cartera (${movimientosCaja.length})` },
          { id: 'margen', label: `Margen Real OS (${ordenes.length})` },
          { id: 'siigo', label: `Exportador Siigo M7.2 (${lotesSiigo.length} lotes)` },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2 rounded-xl text-xs font-bold border ${tab === t.id ? 'bg-[#234c74] text-white' : 'bg-white dark:bg-slate-900'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'caja' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={(e) => { e.preventDefault(); registrarMovimientoCaja(movForm, user.id).then(() => notify('ok', 'Movimiento registrado.')).catch((err) => notify('err', err.message)); }} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><Plus className="w-4 h-4 text-[#f7931b]" /> Nuevo Movimiento</h2>
            <select value={movForm.tipo} onChange={(e) => setMovForm({ ...movForm, tipo: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent">
              {['egreso_gasto_fijo', 'obligacion_tributaria', 'egreso_costo_os', 'egreso_imprevisto_reproceso', 'ingreso_factura'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input value={movForm.concepto} onChange={(e) => setMovForm({ ...movForm, concepto: e.target.value })} placeholder="Concepto" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
            <input type="number" min="1" value={movForm.montoEsperadoCOP} onChange={(e) => setMovForm({ ...movForm, montoEsperadoCOP: Number(e.target.value) })} placeholder="Monto esperado COP" className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" required />
            <input type="date" value={movForm.fechaEsperada} onChange={(e) => setMovForm({ ...movForm, fechaEsperada: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border bg-transparent" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Registrar</button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {movimientosCaja.map((m) => (
              <div key={m.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold">{m.concepto || m.tipo}</span> · Esperado: ${Number(m.montoEsperadoCOP || 0).toLocaleString('es-CO')} · Saldo: <b>${Number(m.saldoPendienteCOP || 0).toLocaleString('es-CO')}</b> · <span className="text-[#f7931b] font-bold">{m.estado}</span>
                </div>
                <div className="flex gap-1.5">
                  {m.saldoPendienteCOP > 0 && (
                    <button onClick={() => handleRecaudo(m)} disabled={busy} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1">
                      <DollarSign className="w-3 h-3" /> Recaudo
                    </button>
                  )}
                  {m.tipo === 'ingreso_factura' && (
                    <button onClick={() => handleNotaCredito(m)} disabled={busy} className="px-2.5 py-1 rounded-lg border font-bold">
                      Nota Crédito
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'margen' && (
        <div className="space-y-2">
          {ordenes.map((o) => {
            const mr = calcularMargenRealOS(o.id, movimientosCaja);
            return (
              <div key={o.id} className="bg-white dark:bg-slate-900 border rounded-2xl p-3.5 text-xs flex flex-wrap justify-between gap-2">
                <span><b>{o.consecutivoOS}</b> · {o.clienteNombre} · Ingreso ex-IVA: ${mr.ingresoNetoFacturadoCOP.toLocaleString('es-CO')} · Egresos: ${mr.egresosRealesCOP.toLocaleString('es-CO')}</span>
                <span className="font-extrabold text-[#234c74] dark:text-[#f7931b]">
                  Margen Real: {mr.margenRealOSPct !== null ? `${mr.margenRealOSPct}%` : 'Sin facturar'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'siigo' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-bold">
            Archivo 2 (Facturas Venta) homologado a las 32 columnas oficiales de Siigo Nube (máx. 500 filas por lote sin partir facturas). Archivos 1 y 3 permanecen en borrador hasta recibir sus .xlsx de Contadora.
          </div>
          {[
            { key: 'terceros', label: 'Archivo 1 · Terceros (Borrador)', res: siigoPreview.terceros, headers: ['NIT', 'Razón Social', 'Dirección', 'Correo', 'Responsabilidad'] },
            { key: 'facturas_venta', label: 'Archivo 2 · Facturas Venta (32 cols Siigo)', res: siigoPreview.facturas_venta, headers: SIIGO_FACTURA_VENTA_HEADERS },
            { key: 'gastos_comprobante', label: 'Archivo 3 · Gastos (Borrador)', res: siigoPreview.gastos_comprobante, headers: ['Fecha', 'Categoría', 'Descripción', 'Valor', 'OS'] },
          ].map((sec) => (
            <div key={sec.key} className="bg-white dark:bg-slate-900 border rounded-2xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">{sec.label} ({sec.res.lotes?.length || 0} lotes listos)</span>
                {sec.res.error && <span className="text-rose-600 font-bold">{sec.res.error}</span>}
              </div>
              {(sec.res.lotes || []).map((lote, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-xl border">
                  <span>Lote #{i + 1}: {lote.documentos.length} docs · {lote.totalFilas} filas</span>
                  <button onClick={() => handleExportSiigo(sec.key, lote, sec.headers)} disabled={busy} className="px-3 py-1 rounded-lg bg-[#234c74] text-white font-bold flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> Exportar y Sellar
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.tesoreria} />
    </div>
  );
}
