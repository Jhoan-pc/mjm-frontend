import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ERP_PARAMETROS,
  LINEAS_CON_INGRESO_EQUIPO,
  calculateDianDV,
  cleanTaxId,
  normalizeWhatsappE164,
  syncHijoDesdeDesviacion,
  syncDesviacionDesdePrecio,
  aplicarIpcPadre,
  calcularHojaCosteo,
  calcularTotalesCotizacion,
  calcularDeltasVersionesCotizacion,
  calcularEstadoMovimientoCaja,
  calcularMargenRealOS,
  calcularPoliticaStock,
  calcularCycleTimeNeto,
  evaluarPulsoComercial,
  SIIGO_FACTURA_VENTA_HEADERS,
  buildSiigoFacturaVentaFilas,
  particionarLotesSiigo,
  generarLotesSiigo,
  conversionYTiempoRespuesta,
  aplicarReprocesoEx04,
  canTransitionOportunidad,
  canTransitionCotizacion,
  canTransitionOS,
  evaluarWatchdogOperativo,
} from '../src/utils/erpCore.js';

test('Escenario 1: Línea sin ingreso de equipo avanza a 6_entregada_cerrada sin erp_equipos_os', () => {
  assert.equal(LINEAS_CON_INGRESO_EQUIPO.has('capacitacion'), false);
  const res = canTransitionOS({
    os: { estado: '3_en_ejecucion', lineaNegocio: 'capacitacion', requiereIngresoEquipo: false },
    destino: '4_pendiente_liberacion',
    rol: 'mjm_asistente',
    contexto: { equipos: [] },
  });
  assert.equal(res.allowed, true);
});

test('Escenario 2: Compuerta Mantenimiento bloquea sin descargoMantenimientoFirmado', () => {
  const blocked = canTransitionOS({
    os: { estado: '2_programada', lineaNegocio: 'mantenimiento', descargoMantenimientoFirmado: false },
    destino: '3_en_ejecucion',
    rol: 'mjm_apoyo',
  });
  assert.deepEqual(blocked, { allowed: false, reason: 'DESCARGO_REQUERIDO' });

  const ok = canTransitionOS({
    os: { estado: '2_programada', lineaNegocio: 'mantenimiento', descargoMantenimientoFirmado: true },
    destino: '3_en_ejecucion',
    rol: 'mjm_apoyo',
  });
  assert.equal(ok.allowed, true);
});

test('Escenario 3: Liberación 4->5 exclusiva Gerente / SuperAdmin / Suplente mjm_admin activo', () => {
  const os = {
    estado: '4_pendiente_liberacion',
    lineaNegocio: 'calibracion',
    patronesMjmIds: ['pat-1'],
  };
  const contexto = { patrones: [{ id: 'pat-1', estado: 'Vigente' }] };

  for (const rol of ['mjm_admin', 'mjm_asistente', 'mjm_apoyo']) {
    const r = canTransitionOS({ os, destino: '5_liberada', rol, contexto });
    assert.deepEqual(r, { allowed: false, reason: 'LIBERACION_EXCLUSIVA_GERENTE' });
  }

  const gerente = canTransitionOS({ os, destino: '5_liberada', rol: 'mjm_gerente', contexto });
  assert.equal(gerente.allowed, true);

  const suplente = canTransitionOS({
    os,
    destino: '5_liberada',
    rol: 'mjm_admin',
    isSuplenteGerenteActivo: true,
    contexto,
  });
  assert.equal(suplente.allowed, true);
});

test('Escenario 4: Entrega contra pago bloqueada hasta pagado_total', () => {
  const os = { estado: '5_liberada', requierePagoPrevioEntrega: true, estadoPago: 'parcial' };
  const blocked = canTransitionOS({ os, destino: '6_entregada_cerrada', rol: 'mjm_asistente' });
  assert.deepEqual(blocked, { allowed: false, reason: 'PAGO_PENDIENTE_CONTRA_ENTREGA' });

  const ok = canTransitionOS({
    os: { ...os, estadoPago: 'pagado_total' },
    destino: '6_entregada_cerrada',
    rol: 'mjm_asistente',
  });
  assert.equal(ok.allowed, true);
});

test('Escenario 5 & 5b: Totales, Margen con plazo 0 vs crédito 60 y estado movimiento caja', () => {
  const baseCot = {
    lineaPrincipal: 'calibracion',
    descuentoPct: 10,
    ivaPct: 19,
    condicionesPago: 'contado',
    items: [{ cantidad: 1, precioBaseCOP: 1000000, costoEstimadoCOP: 450000, lineaNegocio: 'calibracion' }],
  };
  const r0 = calcularTotalesCotizacion(baseCot, DEFAULT_ERP_PARAMETROS);
  assert.equal(r0.baseNetaCOP, 900000);
  assert.equal(r0.ivaCOP, 171000);
  assert.equal(r0.totalCOP, 1071000);
  assert.equal(r0.margenEstimadoPct, 50);

  const mov = calcularEstadoMovimientoCaja({ montoEsperadoCOP: 1071000, montoPagadoCOP: 500000 });
  assert.equal(mov.saldoPendienteCOP, 571000);
  assert.equal(mov.estado, 'parcial');

  const r60 = calcularTotalesCotizacion({ ...baseCot, condicionesPago: 'credito_60' }, DEFAULT_ERP_PARAMETROS);
  assert.equal(r60.costoFinancieroPlazoCOP, 27000);
  assert.equal(r60.margenEstimadoPct, 47);
});

test('Escenario 5c: Guarda precio sugerido cuando margen + plazo >= 100%', () => {
  const hoja = calcularHojaCosteo({
    costosDirectos: [{ categoria: 'mano_obra', descripcion: 'Lab', montoCOP: 100000 }],
    gastosAsociados: [],
    gastosIndirectosPct: 0,
    colchonImprevistosPct: 0,
    plazoPagoDias: 60,
    tasaFinancieraMensualPct: 1.5,
    margenObjetivoLineaPct: 98,
    margenMinimoLineaPct: 50,
  });
  assert.equal(hoja.error, 'MARGEN_MAS_PLAZO_EXCEDE_100');
  assert.equal(hoja.precioSugeridoObjetivoCOP, null);
});

test('Escenario 8 & 9: Particionado greedy invoice-intact <= 500 filas e idempotencia Siigo', () => {
  const mk = (id, n, loteSiigoId = null) => ({
    id,
    loteSiigoId,
    filas: Array.from({ length: n }, (_, i) => ({ id, row: i })),
  });
  const res = particionarLotesSiigo([
    mk('f-ya', 50, 'LOTE-01'),
    mk('f1', 200),
    mk('f2', 200),
    mk('f3', 150),
  ]);
  assert.equal(res.ok, true);
  assert.equal(res.lotes.length, 2);
  assert.equal(res.lotes[0].totalFilas, 400);
  assert.equal(res.lotes[1].totalFilas, 150);

  const overflow = particionarLotesSiigo([mk('f-big', 501)]);
  assert.equal(overflow.ok, false);
  assert.equal(overflow.error, 'FACTURA_EXCEDE_LIMITE_500');
});

test('Escenario 10: Catálogo Padre -> Hijo + ajuste anual IPC respetando tarifaCongelada', () => {
  const padre = { id: 'p1', precioBasePadreCOP: 100000 };
  const hHerencia = syncHijoDesdeDesviacion({ id: 'h1', modoPricing: 'herencia_pct', desviacionPct: -20, tarifaCongelada: false }, padre);
  assert.equal(hHerencia.precioHijoCOP, 80000);
  assert.equal(syncDesviacionDesdePrecio(hHerencia, padre).desviacionPct, -20);

  const hFijo = { id: 'h2', modoPricing: 'precio_fijo', precioHijoCOP: 50000, tarifaCongelada: false };
  const hCong = { id: 'h3', modoPricing: 'precio_fijo', precioHijoCOP: 70000, tarifaCongelada: true };

  const res = aplicarIpcPadre(padre, [hHerencia, hFijo, hCong], 5);
  assert.equal(res.padre.precioBasePadreCOP, 105000);
  assert.equal(res.hijos[0].precioHijoCOP, 84000);
  assert.equal(res.hijos[1].precioHijoCOP, 52500);
  assert.equal(res.hijos[2].precioHijoCOP, 70000);
});

test('Escenario 11: Reapertura EX-04 exclusiva Gerente / Suplente', () => {
  const blocked = canTransitionOS({ os: { estado: '6_entregada_cerrada' }, destino: '3_en_ejecucion', rol: 'mjm_admin' });
  assert.deepEqual(blocked, { allowed: false, reason: 'REAPERTURA_EX04_EXCLUSIVA_GERENTE' });

  const ok = canTransitionOS({ os: { estado: '6_entregada_cerrada' }, destino: '3_en_ejecucion', rol: 'mjm_gerente' });
  assert.equal(ok.allowed, true);
});

test('Escenario 12: CycleTime Neto promedio y P90 nearest-rank', () => {
  const baseMs = Date.parse('2026-12-01T00:00:00Z');
  const osList = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((h) => ({
    estado: '5_liberada',
    createdAt: new Date(baseMs).toISOString(),
    fechaLiberacion: new Date(baseMs + h * 3600000).toISOString(),
    horasPausadasSLA: 0,
  }));
  const ct = calcularCycleTimeNeto(osList);
  assert.equal(ct.promedio, 55);
  assert.equal(ct.p90, 90);
});

test('Escenario 13: OS subcontratada sin certificadoExternoRecibido bloqueada antes de 4_pendiente_liberacion', () => {
  const blocked = canTransitionOS({
    os: { estado: '3_en_ejecucion', esSubcontratada: true, certificadoExternoRecibido: false },
    destino: '4_pendiente_liberacion',
    rol: 'mjm_asistente',
  });
  assert.deepEqual(blocked, { allowed: false, reason: 'CERTIFICADO_PROVEEDOR_PENDIENTE' });
});

test('Escenario 14: Stock disponible descuenta stockEnDemo además de stockReservado', () => {
  const pol = calcularPoliticaStock(
    { id: 'it-1', stockActual: 5, stockReservado: 1, stockEnDemo: 2, politicaReposicion: 'kanban_minmax', leadTimeProveedorDias: 5, stockMinimoSeguridad: 2 },
    []
  );
  assert.equal(pol.stockDisponible, 2);
});

test('Utilidades DIAN Módulo 11, WhatsApp E.164, Oportunidad mjm_admin y Margen Real', () => {
  assert.equal(cleanTaxId('900.123.456-7'), '900123456');
  assert.equal(calculateDianDV('800197268'), 4);
  assert.equal(calculateDianDV('860002964'), 4);
  assert.deepEqual(normalizeWhatsappE164('310 555 1234'), { valid: true, e164: '+573105551234' });

  const calif = canTransitionOportunidad({
    oportunidad: { estado: 'captada' },
    destino: 'calificada',
    rol: 'mjm_admin',
  });
  assert.equal(calif.allowed, true);

  const mReal = calcularMargenRealOS('os-1', [
    { osId: 'os-1', tipo: 'ingreso_factura', baseGravableExIvaCOP: 1000000, notaCreditoBaseExIvaCOP: 200000 },
    { osId: 'os-1', tipo: 'egreso_costo_os', montoEsperadoCOP: 400000 },
  ]);
  assert.equal(mReal.ingresoNetoFacturadoCOP, 800000);
  assert.equal(mReal.margenRealOSPct, 50);

  const deltas = calcularDeltasVersionesCotizacion(
    { totalCOP: 1000000, margenEstimadoPct: 45 },
    { totalCOP: 900000, margenEstimadoPct: 38.5 }
  );
  assert.deepEqual(deltas, { deltaTotalCOP: -100000, deltaTotalPct: -10, deltaMargenPct: -6.5 });
});

test('Pulso Comercial & Watchdog Operativo determinista', () => {
  const now = Date.parse('2026-12-18T15:00:00Z');
  const pulso = evaluarPulsoComercial(
    { id: 'c1', estado: 'enviada', fechaEnvio: '2026-12-17T10:00:00Z', validezDias: 15 },
    [
      { cotizacionId: 'c1', tipoEvento: 'apertura', createdAt: '2026-12-18T10:00:00Z', deviceFingerprintHash: 'd1' },
      { cotizacionId: 'c1', tipoEvento: 'apertura', createdAt: '2026-12-18T12:00:00Z', deviceFingerprintHash: 'd2' },
    ],
    now
  );
  assert.equal(pulso.estadoPulso, 'caliente');

  const alertas = evaluarWatchdogOperativo({
    ordenes: [{ id: 'os1', consecutivoOS: 'OS-1015', estado: '4_pendiente_liberacion' }],
    patrones: [{ id: 'pat1', nombre: 'Masa 1kg', estado: 'Vencido' }],
  }, DEFAULT_ERP_PARAMETROS, now);
  assert.equal(alertas.some((a) => a.codigo === 'PENDIENTE_LIBERACION_GERENTE'), true);
  assert.equal(alertas.some((a) => a.codigo === 'PATRON_PROPIO_NO_APTO'), true);

  const cotBlocked = canTransitionCotizacion({
    cotizacion: { estado: 'borrador', descuentoPct: 15, hojaCosteo: { semaforoMargen: 'verde' } },
    destino: 'enviada',
    rol: 'mjm_admin',
    params: { umbralDescuentoSinGerenciaPct: 0 },
  });
  assert.deepEqual(cotBlocked, { allowed: false, reason: 'REQUIERE_APROBACION_GERENCIA' });

  const cotSinHoja = canTransitionCotizacion({
    cotizacion: { estado: 'borrador', descuentoPct: 0 },
    destino: 'enviada',
    rol: 'mjm_admin',
    params: { umbralDescuentoSinGerenciaPct: 0 },
  });
  assert.deepEqual(cotSinHoja, { allowed: false, reason: 'HOJA_COSTEO_REQUERIDA' });

  const kpi4 = conversionYTiempoRespuesta(
    [
      { id: 'op1', estado: 'aceptada', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-05T00:00:00Z' },
      { id: 'op2', estado: 'perdida', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z' },
    ],
    [{ id: 'c1', oportunidadId: 'op1', createdAt: '2026-12-01T12:00:00Z' }],
    '2026-12'
  );
  assert.equal(kpi4.tasaConversionPct, 50);
  assert.equal(kpi4.tiempoPromedioCotizacionHoras, 12);

  const ex04 = aplicarReprocesoEx04({
    os: { id: 'os1', estado: '6_entregada_cerrada', reprocesosCount: 0, liberadoPorUid: 'u1', actaEntregaNum: 'ENT-1' },
    equipos: [{ id: 'eq1', estadoEquipo: 'liberado' }],
  });
  assert.equal(ex04.os.estado, '3_en_ejecucion');
  assert.equal(ex04.os.reprocesosCount, 1);
  assert.equal(ex04.os.liberadoPorUid, null);
  assert.equal(ex04.equipos[0].estadoEquipo, 'en_proceso');

  const lotes = generarLotesSiigo({
    clientes: [{ id: 'cli1', perfilFiscalCompleto: true, sincronizadoSiigo: false, filas: [{}] }],
    ordenes: [{ id: 'os1', estado: '5_liberada', pendienteLegalizacionOC: false, filas: [{}] }],
    gastos: [{ id: 'g1', estado: 'aprobado', filas: [{}] }],
  });
  assert.equal(lotes.terceros.lotes.length, 1);
  assert.equal(lotes.facturas_venta.lotes.length, 1);
  assert.equal(lotes.gastos_comprobante.lotes.length, 1);

  const libFaltante = canTransitionOS({
    os: { estado: '4_pendiente_liberacion', lineaNegocio: 'calibracion', patronesMjmIds: ['pat-inexistente'] },
    destino: '5_liberada',
    rol: 'mjm_gerente',
    contexto: { patrones: [] },
  });
  assert.deepEqual(libFaltante, { allowed: false, reason: 'PATRON_PROPIO_NO_ENCONTRADO' });
});

test('Siigo M7.2: 32 columnas oficiales, Fecha DD/MM/AAAA, Descuento COP y Contado vs Crédito', () => {
  assert.equal(SIIGO_FACTURA_VENTA_HEADERS.length, 32);
  assert.equal(SIIGO_FACTURA_VENTA_HEADERS[5], 'Fecha de elaboración  ');

  const cliente = { nit: '900.451.379-5', contactoPrincipal: 'Ana Ruiz', correoFacturacion: 'facturas@levare.co' };
  const params = { siigoTipoComprobanteFactura: '3', siigoCodigoImpuestoIva: '19', siigoFormasPagoMap: { contado: '1', credito: '2' } };

  const filasCredito = buildSiigoFacturaVentaFilas({
    doc: {
      consecutivoOS: 'OS-2026-0010',
      fechaLiberacion: '2026-12-10T15:00:00Z',
      plazoPagoDias: 30,
      condicionesPago: 'credito_30',
      descuentoOSCOP: 10000,
      ivaOSCOP: 57000,
      totalOSCOP: 347000,
      ordenCompraCliente: 'OCS-602',
      items: [
        { codigoProductoSiigo: 'CAL-01', descripcion: 'Calibración Fluke', cantidad: 1, precioUnitarioCOP: 200000 },
        { codigoProductoSiigo: 'MAN-01', descripcion: 'Mantenimiento', cantidad: 1, precioUnitarioCOP: 100000 },
      ],
    },
    cliente,
    params,
    consecutivoNum: '1115',
  });
  assert.equal(filasCredito.length, 2);
  assert.equal(filasCredito[0].length, 32);
  assert.equal(filasCredito[0][0], '3');
  assert.equal(filasCredito[0][1], '1115');
  assert.equal(filasCredito[0][2], '900451379');
  assert.equal(filasCredito[0][5], '10/12/2026');
  assert.equal(filasCredito[0][19] + filasCredito[1][19], 10000);
  assert.equal(filasCredito[0][27], 'Crédito');
  assert.equal(filasCredito[0][28], '2');
  assert.equal(filasCredito[0][29], 347000);
  assert.equal(filasCredito[1][29], '');
  assert.equal(filasCredito[0][30], '09/01/2027');

  const filasContado = buildSiigoFacturaVentaFilas({
    doc: { osId: 'os-1', consecutivoOS: 'OS-2026-0011', titulo: 'Hito 1', montoHitoCOP: 500000, fechaLiberacion: '2026-12-10T15:00:00Z', plazoPagoDias: 0 },
    cliente,
    params,
    consecutivoNum: '1116',
    esHito: true,
  });
  assert.equal(filasContado.length, 1);
  assert.equal(filasContado[0].length, 32);
  assert.equal(filasContado[0][27], 'Contado');
  assert.equal(filasContado[0][28], '1');
  assert.equal(filasContado[0][29], 500000);
  assert.equal(filasContado[0][30], '');
});

test('Totales Cotización: preserva costo financiero credito_60 con o sin condicionesPago explícito', () => {
  const items = [{ cantidad: 1, precioBaseCOP: 1000000, costoEstimadoCOP: 450000, lineaNegocio: 'calibracion' }];
  const hoja = { costoTotalPresupuestadoCOP: 450000, plazoPagoDias: 60, margenObjetivoLineaPct: 45, margenMinimoLineaPct: 30 };

  const conCond = calcularTotalesCotizacion({ items, descuentoPct: 10, ivaPct: 19, condicionesPago: 'credito_60', hojaCosteo: hoja });
  assert.equal(conCond.baseNetaCOP, 900000);
  assert.equal(conCond.costoFinancieroPlazoCOP, 27000);
  assert.equal(conCond.margenEstimadoPct, 47);

  const sinCond = calcularTotalesCotizacion({ items, descuentoPct: 10, ivaPct: 19, hojaCosteo: hoja });
  assert.equal(sinCond.costoFinancieroPlazoCOP, 27000);
  assert.equal(sinCond.margenEstimadoPct, 47);
});
