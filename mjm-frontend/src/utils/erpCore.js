/**
 * @fileoverview Núcleo puro determinista del ERP Interno MJM (Fase 2).
 * Cero dependencias de Firebase, DOM o red. JavaScript ES Modules + JSDoc.
 * Contrato: docs/architecture/SPEC_FASE_2_ERP_MJM.md (v2.4.1)
 */

export const MJM_INTERNAL_TENANT_ID = 'mjm-interno';

/** @typedef {'superadmin'|'mjm_gerente'|'mjm_admin'|'mjm_asistente'|'mjm_apoyo'|'mjm_contadora'} RolInternoMJM */

export const ROLES_INTERNOS_MJM = Object.freeze([
  'mjm_gerente',
  'mjm_admin',
  'mjm_asistente',
  'mjm_apoyo',
  'mjm_contadora',
]);

/** @typedef {'calibracion'|'verificacion'|'mantenimiento'|'asesoria_consultoria'|'planes_aseguramiento'|'capacitacion'|'software_saas'|'suministros_industriales'} LineaNegocioMJM */

export const LINEAS_NEGOCIO_MJM = Object.freeze([
  'calibracion',
  'verificacion',
  'mantenimiento',
  'asesoria_consultoria',
  'planes_aseguramiento',
  'capacitacion',
  'software_saas',
  'suministros_industriales',
]);

export const LINEAS_CON_INGRESO_EQUIPO = new Set([
  'calibracion',
  'verificacion',
  'mantenimiento',
]);

export const DEFAULT_MARGENES_POR_LINEA = Object.freeze({
  calibracion: { objetivoPct: 45, minimoPct: 30 },
  verificacion: { objetivoPct: 45, minimoPct: 30 },
  mantenimiento: { objetivoPct: 40, minimoPct: 25 },
  asesoria_consultoria: { objetivoPct: 50, minimoPct: 35 },
  planes_aseguramiento: { objetivoPct: 45, minimoPct: 30 },
  capacitacion: { objetivoPct: 55, minimoPct: 35 },
  software_saas: { objetivoPct: 70, minimoPct: 50 },
  suministros_industriales: { objetivoPct: 25, minimoPct: 15 },
});

export const DEFAULT_ERP_PARAMETROS = Object.freeze({
  umbralDescuentoSinGerenciaPct: 0,
  umbralCompraAsistenteCOP: 200000,
  umbralCompraAdminSinGerenciaCOP: 1000000,
  slaRespuestaReclamacionHoras: 24,
  criterioUrgenciaHorasMax: 48,
  revisionExternaMuestraPct: 10,
  retencionDocumentalAnios: 5,
  versionManualOficial: '2.0',
  ivaDefaultPct: 19,
  gastosIndirectosPct: 10,
  tasaFinancieraMensualPct: 1.5,
  colchonImprevistosDefaultPct: 0,
  umbralDesviacionCostoPct: 10,
  diasMaxCustodiaPostLiberacion: 15,
  diasSobrestockSinRotacion: 90,
  umbralSaturacionCapacidadPct: 80,
  horasSemanalesCapacidadLab: 40,
  diasAvisoPatronPropioMjm: 60,
  modoAusenciaGerente: false,
  gerenteSuplenteUid: null,
  suplenciaHastaEpochMs: null,
  margenMacroPisoRatio: 0.5,
  margenesPorLinea: DEFAULT_MARGENES_POR_LINEA,
  simuladorDefaults: {
    extensionMesesRiesgoBaja: 24,
    extensionMesesRiesgoMedia: 18,
    verificacionIntermediaFrecuenciaMeses: 6,
    costoVerificacionDefaultSiFaltaCOP: 25000,
    descuentoConsolidacionInHousePct: 15,
    tarifaLicenciaSaasMensualCOP: 290000,
    descuentoAcuerdoMjmPct: 12,
  },
});

const DIAN_PESOS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/**
 * Convierte cualquier valor en número finito seguro (fallback 0).
 * @param {unknown} x
 * @returns {number}
 */
export function toSafeNumber(x) {
  if (x === null || x === undefined || x === '') return 0;
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Restringe un número dentro de [min, max].
 * @param {unknown} x
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clampNumber(x, min, max) {
  const n = toSafeNumber(x);
  return Math.min(max, Math.max(min, n));
}

/**
 * Parsea YYYY-MM-DD al inicio del día en America/Bogota (-05:00).
 * @param {string} ymd
 * @returns {number}
 */
export function parseStartOfDayBogotaMs(ymd) {
  if (!ymd || typeof ymd !== 'string') return NaN;
  return Date.parse(`${ymd.trim()}T00:00:00.000-05:00`);
}

/**
 * Parsea YYYY-MM-DD al fin del día en America/Bogota (-05:00).
 * @param {string} ymd
 * @returns {number}
 */
export function parseEndOfDayBogotaMs(ymd) {
  if (!ymd || typeof ymd !== 'string') return NaN;
  return Date.parse(`${ymd.trim()}T23:59:59.999-05:00`);
}

/**
 * Horas transcurridas entre dos timestamps ISO (o epoch ms).
 * @param {string|number} a
 * @param {string|number} b
 * @returns {number}
 */
export function horasEntre(a, b) {
  const ta = typeof a === 'number' ? a : Date.parse(a);
  const tb = typeof b === 'number' ? b : Date.parse(b);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 0;
  return (tb - ta) / 3600000;
}

/**
 * Normaliza texto para búsqueda insensible a tildes, mayúsculas y ñ.
 * @param {unknown} str
 * @returns {string}
 */
export function normalizeSearchText(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/gi, 'n')
    .toLowerCase()
    .trim();
}

/**
 * Normaliza teléfono colombiano/internacional a formato E.164 (^\+[1-9]\d{1,14}$).
 * Si recibe móvil colombiano de 10 dígitos (ej. 3101234567), antepone +57.
 * @param {unknown} raw
 * @returns {{ valid: boolean, e164: string|null }}
 */
export function normalizeWhatsappE164(raw) {
  const cleaned = String(raw ?? '').replace(/[\s\-().]/g, '');
  if (!cleaned) return { valid: false, e164: null };
  let candidate = cleaned;
  if (!candidate.startsWith('+') && /^3\d{9}$/.test(candidate)) {
    candidate = `+57${candidate}`;
  } else if (!candidate.startsWith('+') && /^573\d{9}$/.test(candidate)) {
    candidate = `+${candidate}`;
  }
  const valid = /^\+[1-9]\d{1,14}$/.test(candidate);
  return { valid, e164: valid ? candidate : null };
}

/**
 * Extrae el NIT base numérico sin puntos, espacios ni dígito de verificación tras guion.
 * @param {unknown} nitRaw
 * @returns {string}
 */
export function cleanTaxId(nitRaw) {
  const str = String(nitRaw ?? '').trim();
  if (!str) return '';
  const withoutDv = str.includes('-') ? str.split('-')[0] : str;
  return withoutDv.replace(/\D/g, '');
}

/**
 * Calcula el Dígito de Verificación DIAN (Módulo 11 colombiano).
 * @param {unknown} nitRaw
 * @returns {number|null}
 */
export function calculateDianDV(nitRaw) {
  const digits = cleanTaxId(nitRaw);
  if (!digits || digits.length > DIAN_PESOS.length) return null;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const d = Number(digits[digits.length - 1 - i]);
    sum += d * DIAN_PESOS[i];
  }
  const rem = sum % 11;
  return rem > 1 ? 11 - rem : rem;
}

// ---------------------------------------------------------------------------
// 3.1.1 Catálogo Padre -> Hijo & IPC
// ---------------------------------------------------------------------------

export function syncHijoDesdeDesviacion(hijo, padre) {
  const basePadre = Math.max(0, toSafeNumber(padre?.precioBasePadreCOP));
  const desv = toSafeNumber(hijo?.desviacionPct);
  return {
    ...hijo,
    precioHijoCOP: Math.max(0, Math.round(basePadre * (1 + desv / 100))),
  };
}

export function syncDesviacionDesdePrecio(hijo, padre) {
  const basePadre = toSafeNumber(padre?.precioBasePadreCOP);
  if (basePadre <= 0) {
    return { ...hijo, desviacionPct: 0 };
  }
  const precioHijo = Math.max(0, toSafeNumber(hijo?.precioHijoCOP));
  return {
    ...hijo,
    desviacionPct: Math.round(((precioHijo / basePadre) - 1) * 10000) / 100,
  };
}

export function aplicarIpcPadre(padre, hijos, ipcPct) {
  const ipc = clampNumber(ipcPct, 0, 30);
  const nuevoPadreCOP = Math.round(Math.max(0, toSafeNumber(padre?.precioBasePadreCOP)) * (1 + ipc / 100));
  const padreActualizado = { ...padre, precioBasePadreCOP: nuevoPadreCOP };
  const hijosActualizados = (Array.isArray(hijos) ? hijos : []).map((h) => {
    if (h?.tarifaCongelada) return { ...h };
    if (h?.modoPricing === 'herencia_pct') {
      return syncHijoDesdeDesviacion(h, padreActualizado);
    }
    return {
      ...h,
      precioHijoCOP: Math.max(0, Math.round(toSafeNumber(h?.precioHijoCOP) * (1 + ipc / 100))),
    };
  });
  return { padre: padreActualizado, hijos: hijosActualizados };
}

export function calcularPrecioUnitarioItem(item) {
  const suma =
    toSafeNumber(item?.precioBaseCOP) +
    toSafeNumber(item?.factorModalidadCOP) +
    toSafeNumber(item?.factorViaticosCOP) +
    toSafeNumber(item?.factorUrgenciaCOP);
  return Math.max(0, Math.round(suma));
}

// ---------------------------------------------------------------------------
// 3.1.2 & 3.1.3 Hoja de Costeo, Totales, Plazo, Modo Macro & Semáforo
// ---------------------------------------------------------------------------

export function plazoDiasDesdeCondicion(condicionesPago, plazoManualHitos = 0) {
  if (condicionesPago === 'credito_30') return 30;
  if (condicionesPago === 'credito_60') return 60;
  if (condicionesPago === 'hitos') return Math.max(0, toSafeNumber(plazoManualHitos));
  return 0;
}

export function resolverUmbralesMargen(items, margenesPorLinea = DEFAULT_MARGENES_POR_LINEA, lineaPrincipal = 'calibracion') {
  const mapa = margenesPorLinea || DEFAULT_MARGENES_POR_LINEA;
  const fallback = mapa[lineaPrincipal] || { objetivoPct: 40, minimoPct: 25 };
  const lista = Array.isArray(items) ? items : [];
  if (lista.length === 0) {
    return { margenObjetivoLineaPct: fallback.objetivoPct, margenMinimoLineaPct: fallback.minimoPct };
  }
  let sumaBase = 0;
  let sumaObj = 0;
  let sumaMin = 0;
  for (const it of lista) {
    const base = Math.max(0, toSafeNumber(it?.cantidad) * calcularPrecioUnitarioItem(it));
    const umb = mapa[it?.lineaNegocio] || fallback;
    sumaBase += base;
    sumaObj += toSafeNumber(umb.objetivoPct) * base;
    sumaMin += toSafeNumber(umb.minimoPct) * base;
  }
  if (sumaBase <= 0) {
    return { margenObjetivoLineaPct: fallback.objetivoPct, margenMinimoLineaPct: fallback.minimoPct };
  }
  return {
    margenObjetivoLineaPct: Math.round((sumaObj / sumaBase) * 100) / 100,
    margenMinimoLineaPct: Math.round((sumaMin / sumaBase) * 100) / 100,
  };
}

export function calcularHojaCosteo(hojaInput = {}, params = DEFAULT_ERP_PARAMETROS) {
  const costosDirectos = Array.isArray(hojaInput.costosDirectos) ? hojaInput.costosDirectos : [];
  const gastosAsociados = Array.isArray(hojaInput.gastosAsociados) ? hojaInput.gastosAsociados : [];
  const costoDirectoTotalCOP = Math.round(costosDirectos.reduce((acc, c) => acc + Math.max(0, toSafeNumber(c?.montoCOP)), 0));
  const gastosAsociadosTotalCOP = Math.round(gastosAsociados.reduce((acc, g) => acc + Math.max(0, toSafeNumber(g?.montoCOP)), 0));
  const baseDirectaYGastosCOP = costoDirectoTotalCOP + gastosAsociadosTotalCOP;

  const gastosIndirectosPct = clampNumber(hojaInput.gastosIndirectosPct ?? params.gastosIndirectosPct ?? 10, 0, 100);
  const colchonImprevistosPct = clampNumber(hojaInput.colchonImprevistosPct ?? params.colchonImprevistosDefaultPct ?? 0, 0, 100);
  const gastosIndirectosCOP = Math.round(baseDirectaYGastosCOP * (gastosIndirectosPct / 100));
  const colchonImprevistosCOP = Math.round(baseDirectaYGastosCOP * (colchonImprevistosPct / 100));
  const costoTotalPresupuestadoCOP = baseDirectaYGastosCOP + gastosIndirectosCOP + colchonImprevistosCOP;

  const plazoPagoDias = Math.max(0, toSafeNumber(hojaInput.plazoPagoDias));
  const tasaFinancieraMensualPct = Math.max(0, toSafeNumber(hojaInput.tasaFinancieraMensualPct ?? params.tasaFinancieraMensualPct ?? 1.5));
  const tasaFinanciamientoPlazo = (plazoPagoDias / 30) * (tasaFinancieraMensualPct / 100);
  const baseSimuladaCOP = Math.max(0, Math.round(toSafeNumber(hojaInput.baseSimuladaCOP)));
  const costoFinancieroPlazoCOP = Math.round(baseSimuladaCOP * tasaFinanciamientoPlazo);

  const margenObjetivoLineaPct = toSafeNumber(hojaInput.margenObjetivoLineaPct);
  const margenMinimoLineaPct = toSafeNumber(hojaInput.margenMinimoLineaPct);
  const denom = 1 - (margenObjetivoLineaPct / 100) - tasaFinanciamientoPlazo;
  const precioSugeridoObjetivoCOP = denom > 0 ? Math.round(costoTotalPresupuestadoCOP / denom) : null;
  const error = denom > 0 ? null : 'MARGEN_MAS_PLAZO_EXCEDE_100';

  return {
    ...hojaInput,
    costosDirectos,
    gastosAsociados,
    gastosIndirectosPct,
    gastosIndirectosCOP,
    colchonImprevistosPct,
    colchonImprevistosCOP,
    plazoPagoDias,
    tasaFinancieraMensualPct,
    baseSimuladaCOP,
    costoFinancieroPlazoCOP,
    costoDirectoTotalCOP,
    gastosAsociadosTotalCOP,
    costoTotalPresupuestadoCOP,
    margenObjetivoLineaPct,
    margenMinimoLineaPct,
    precioSugeridoObjetivoCOP,
    error,
  };
}

export function calcularTotalesCotizacion(cot = {}, params = DEFAULT_ERP_PARAMETROS) {
  const items = Array.isArray(cot.items) ? cot.items : [];
  const subtotalCOP = Math.round(
    items.reduce((acc, it) => acc + Math.max(0, toSafeNumber(it?.cantidad)) * calcularPrecioUnitarioItem(it), 0)
  );
  const descuentoPct = clampNumber(cot.descuentoPct, 0, 100);
  const valorDescuentoCOP = Math.round(subtotalCOP * (descuentoPct / 100));
  const baseNetaCOP = Math.max(0, subtotalCOP - valorDescuentoCOP);
  const ivaPct = clampNumber(cot.ivaPct ?? params.ivaDefaultPct ?? 19, 0, 100);
  const ivaCOP = Math.round(baseNetaCOP * (ivaPct / 100));
  const totalCOP = baseNetaCOP + ivaCOP;

  const costoTotalCOP = cot.hojaCosteo
    ? Math.max(0, Math.round(toSafeNumber(cot.hojaCosteo.costoTotalPresupuestadoCOP)))
    : Math.round(items.reduce((acc, it) => acc + Math.max(0, toSafeNumber(it?.cantidad)) * Math.max(0, toSafeNumber(it?.costoEstimadoCOP)), 0));

  const plazoPagoDias = cot.condicionesPago
    ? plazoDiasDesdeCondicion(cot.condicionesPago, cot.hojaCosteo?.plazoPagoDias ?? cot.plazoPagoDias ?? 0)
    : Math.max(0, toSafeNumber(cot.hojaCosteo?.plazoPagoDias ?? cot.plazoPagoDias ?? 0));
  const tasaMensual = Math.max(0, toSafeNumber(cot.hojaCosteo?.tasaFinancieraMensualPct ?? params.tasaFinancieraMensualPct ?? 1.5));
  const tasaFinanciamientoPlazo = (plazoPagoDias / 30) * (tasaMensual / 100);
  const costoFinancieroPlazoCOP = Math.round(baseNetaCOP * tasaFinanciamientoPlazo);

  const margenEstimadoPct = baseNetaCOP > 0
    ? Math.round(((baseNetaCOP - costoTotalCOP - costoFinancieroPlazoCOP) / baseNetaCOP) * 10000) / 100
    : 0;

  const { margenObjetivoLineaPct, margenMinimoLineaPct } = cot.hojaCosteo?.margenObjetivoLineaPct !== undefined
    ? {
        margenObjetivoLineaPct: toSafeNumber(cot.hojaCosteo.margenObjetivoLineaPct),
        margenMinimoLineaPct: toSafeNumber(cot.hojaCosteo.margenMinimoLineaPct),
      }
    : resolverUmbralesMargen(items, params.margenesPorLinea, cot.lineaPrincipal);

  const modoNegociacionMacro = Boolean(cot.hojaCosteo?.modoNegociacionMacro ?? cot.modoNegociacionMacro);
  const pisoRatio = toSafeNumber(params.margenMacroPisoRatio ?? 0.5) || 0.5;
  let semaforoMargen;
  if (modoNegociacionMacro) {
    const pisoMacroPct = margenMinimoLineaPct * pisoRatio;
    semaforoMargen = margenEstimadoPct >= pisoMacroPct ? 'amarillo_sacrificio' : 'rojo_bloqueado';
  } else if (margenEstimadoPct >= margenObjetivoLineaPct) {
    semaforoMargen = 'verde';
  } else if (margenEstimadoPct >= margenMinimoLineaPct) {
    semaforoMargen = 'amarillo_sacrificio';
  } else {
    semaforoMargen = 'rojo_bloqueado';
  }

  return {
    subtotalCOP,
    descuentoPct,
    valorDescuentoCOP,
    baseNetaCOP,
    ivaPct,
    ivaCOP,
    totalCOP,
    costoTotalCOP,
    plazoPagoDias,
    costoFinancieroPlazoCOP,
    margenEstimadoPct,
    margenObjetivoLineaPct,
    margenMinimoLineaPct,
    semaforoMargen,
  };
}

/**
 * Calcula deltas de precio y margen entre dos versiones de cotización (portado de frufresco).
 * @param {object} versionBase
 * @param {object} versionActual
 */
export function calcularDeltasVersionesCotizacion(versionBase, versionActual) {
  const totalBase = toSafeNumber(versionBase?.totalCOP);
  const totalActual = toSafeNumber(versionActual?.totalCOP);
  const margenBase = toSafeNumber(versionBase?.margenEstimadoPct);
  const margenActual = toSafeNumber(versionActual?.margenEstimadoPct);
  const deltaTotalCOP = totalActual - totalBase;
  const deltaTotalPct = totalBase > 0 ? Math.round((deltaTotalCOP / totalBase) * 10000) / 100 : 0;
  const deltaMargenPct = Math.round((margenActual - margenBase) * 100) / 100;
  return { deltaTotalCOP, deltaTotalPct, deltaMargenPct };
}

// ---------------------------------------------------------------------------
// 3.1.4 Margen Real por OS & Caja
// ---------------------------------------------------------------------------

export function calcularEstadoMovimientoCaja(mov = {}, nowMs = Date.now()) {
  const montoEsperadoCOP = Math.max(0, Math.round(toSafeNumber(mov.montoEsperadoCOP)));
  const montoPagadoCOP = clampNumber(Math.round(toSafeNumber(mov.montoPagadoCOP)), 0, montoEsperadoCOP);
  const saldoPendienteCOP = Math.max(0, montoEsperadoCOP - montoPagadoCOP);
  let estado = 'proyectado';
  if (montoEsperadoCOP > 0 && saldoPendienteCOP === 0) {
    estado = 'pagado';
  } else if (montoPagadoCOP > 0) {
    estado = 'parcial';
  } else if (mov.fechaEsperada && parseEndOfDayBogotaMs(mov.fechaEsperada) < nowMs) {
    estado = 'vencido';
  }
  return { montoEsperadoCOP, montoPagadoCOP, saldoPendienteCOP, estado };
}

export function calcularMargenRealOS(osId, movimientosCaja = []) {
  const movs = (Array.isArray(movimientosCaja) ? movimientosCaja : []).filter((m) => m?.osId === osId);
  let ingresoNetoFacturadoCOP = 0;
  let sumEgresosRealesOSCOP = 0;

  for (const m of movs) {
    if (m.tipo === 'ingreso_factura') {
      const base = Math.max(0, toSafeNumber(m.baseGravableExIvaCOP));
      const nc = clampNumber(m.notaCreditoBaseExIvaCOP ?? 0, 0, base);
      ingresoNetoFacturadoCOP += base - nc;
    } else if (m.tipo === 'egreso_costo_os' || m.tipo === 'egreso_imprevisto_reproceso') {
      sumEgresosRealesOSCOP += Math.max(0, toSafeNumber(m.montoEsperadoCOP));
    }
  }

  const margenRealOSPct = ingresoNetoFacturadoCOP > 0
    ? Math.round(((ingresoNetoFacturadoCOP - sumEgresosRealesOSCOP) / ingresoNetoFacturadoCOP) * 10000) / 100
    : null;

  return { ingresoNetoFacturadoCOP, sumEgresosRealesOSCOP, margenRealOSPct };
}

export function calcularMargenRealPromedio(osIds, movimientosCaja = []) {
  const uniqueIds = Array.from(new Set((Array.isArray(osIds) ? osIds : []).filter(Boolean)));
  let sumIng = 0;
  let sumEgr = 0;
  for (const id of uniqueIds) {
    const r = calcularMargenRealOS(id, movimientosCaja);
    if (r.ingresoNetoFacturadoCOP > 0) {
      sumIng += r.ingresoNetoFacturadoCOP;
      sumEgr += r.sumEgresosRealesOSCOP;
    }
  }
  return sumIng > 0 ? Math.round(((sumIng - sumEgr) / sumIng) * 10000) / 100 : null;
}

// ---------------------------------------------------------------------------
// 3.1.5 Balanceo Lean de Vitrina
// ---------------------------------------------------------------------------

export function calcularPoliticaStock(item = {}, movimientos = [], diasPeriodo = 90, nowMs = Date.now()) {
  const periodo = toSafeNumber(diasPeriodo) > 0 ? toSafeNumber(diasPeriodo) : 90;
  const limiteMs = nowMs - periodo * 86400000;
  const unidadesVendidasPeriodo = (Array.isArray(movimientos) ? movimientos : [])
    .filter((m) =>
      m?.itemId === item.id &&
      (m.tipo === 'salida_venta_vitrina' || m.tipo === 'salida_consumo_os') &&
      Date.parse(m.createdAt) >= limiteMs
    )
    .reduce((acc, m) => acc + Math.max(0, toSafeNumber(m.cantidad)), 0);

  const stockActual = Math.max(0, toSafeNumber(item.stockActual));
  const stockReservado = Math.max(0, toSafeNumber(item.stockReservado));
  const stockEnDemo = Math.max(0, toSafeNumber(item.stockEnDemo));
  const stockDisponible = Math.max(0, stockActual - stockReservado - stockEnDemo);

  const demandaDiariaPromedio = unidadesVendidasPeriodo / periodo;
  const taktVentaDias = unidadesVendidasPeriodo > 0
    ? Math.round((periodo / unidadesVendidasPeriodo) * 100) / 100
    : null;

  const leadTime = Math.max(0, toSafeNumber(item.leadTimeProveedorDias));
  const stockMinSeg = Math.max(0, toSafeNumber(item.stockMinimoSeguridad));
  const stockMaxConfig = Math.max(0, toSafeNumber(item.stockMaximo));
  const esKanban = item.politicaReposicion === 'kanban_minmax';

  const puntoReorden = esKanban ? Math.ceil(demandaDiariaPromedio * leadTime) + stockMinSeg : 0;
  const stockMaximoEfectivo = !esKanban
    ? 0
    : (stockMaxConfig > 0 ? stockMaxConfig : puntoReorden + Math.ceil(demandaDiariaPromedio * Math.max(leadTime, 30)));
  const cantidadSugeridaCompra = esKanban && stockDisponible <= puntoReorden
    ? Math.max(0, stockMaximoEfectivo - stockDisponible)
    : 0;

  return {
    unidadesVendidasPeriodo,
    stockDisponible,
    demandaDiariaPromedio,
    taktVentaDias,
    puntoReorden,
    stockMaximoEfectivo,
    cantidadSugeridaCompra,
  };
}

// ---------------------------------------------------------------------------
// 3.1.6 & 3.1.7 KPIs del Manual & Dirección
// ---------------------------------------------------------------------------

export function isOsAtrasada(os, nowMs = Date.now()) {
  if (!os || ['5_liberada', '6_entregada_cerrada', 'cancelada', 'bloqueada_excepcion'].includes(os.estado)) {
    return false;
  }
  const limite = parseEndOfDayBogotaMs(os.fechaCompromiso);
  if (!Number.isFinite(limite)) return false;
  return limite + Math.max(0, toSafeNumber(os.horasPausadasSLA)) * 3600000 < nowMs;
}

export function osAtrasadasCount(osList = [], nowMs = Date.now()) {
  return (Array.isArray(osList) ? osList : []).filter((os) => isOsAtrasada(os, nowMs)).length;
}

export function carteraVencidaCOP(movs = [], nowMs = Date.now()) {
  return (Array.isArray(movs) ? movs : [])
    .filter((m) => m?.tipo === 'ingreso_factura' && m.estado !== 'pagado' && parseEndOfDayBogotaMs(m.fechaEsperada) < nowMs)
    .reduce((acc, m) => acc + Math.max(0, toSafeNumber(m.saldoPendienteCOP)), 0);
}

export function cajaProyectadaVsReal(movs = [], desdeYmd, hastaYmd) {
  let ingresosProyectadosCOP = 0;
  let ingresosRealesCOP = 0;
  let egresosProyectadosCOP = 0;
  let egresosRealesCOP = 0;

  const inRange = (ymd) => Boolean(ymd) && (!desdeYmd || ymd >= desdeYmd) && (!hastaYmd || ymd <= hastaYmd);

  for (const m of Array.isArray(movs) ? movs : []) {
    const esIngreso = m?.tipo === 'ingreso_factura' || m?.tipo === 'recaudo_real';
    const esEgreso = ['egreso_costo_os', 'egreso_imprevisto_reproceso', 'egreso_gasto_fijo', 'obligacion_tributaria'].includes(m?.tipo);
    if (!esIngreso && !esEgreso) continue;

    if (inRange(m.fechaEsperada)) {
      if (esIngreso) ingresosProyectadosCOP += Math.max(0, toSafeNumber(m.montoEsperadoCOP));
      else egresosProyectadosCOP += Math.max(0, toSafeNumber(m.montoEsperadoCOP));
    }
    if (toSafeNumber(m.montoPagadoCOP) > 0 && m.fechaReal && inRange(m.fechaReal)) {
      if (esIngreso) ingresosRealesCOP += Math.max(0, toSafeNumber(m.montoPagadoCOP));
      else egresosRealesCOP += Math.max(0, toSafeNumber(m.montoPagadoCOP));
    }
  }
  return {
    ingresosProyectadosCOP,
    ingresosRealesCOP,
    egresosProyectadosCOP,
    egresosRealesCOP,
    saldoNetoProyectadoCOP: ingresosProyectadosCOP - egresosProyectadosCOP,
    saldoNetoRealCOP: ingresosRealesCOP - egresosRealesCOP,
    flujoNetoRealCOP: ingresosRealesCOP - egresosRealesCOP,
  };
}

export function conversionYTiempoRespuesta(oportunidades = [], cotizaciones = [], mesYm = '') {
  const ops = Array.isArray(oportunidades) ? oportunidades : [];
  const cots = Array.isArray(cotizaciones) ? cotizaciones : [];
  const matchMes = (iso) => !mesYm || String(iso || '').startsWith(mesYm);

  const cerradas = ops.filter((o) => ['aceptada', 'perdida'].includes(o?.estado) && matchMes(o.updatedAt));
  const aceptadas = cerradas.filter((o) => o.estado === 'aceptada').length;
  const tasaConversionPct = cerradas.length > 0 ? Math.round((aceptadas / cerradas.length) * 10000) / 100 : 0;

  const opsById = new Map(ops.filter((o) => o?.id).map((o) => [o.id, o]));
  const deltas = [];
  for (const c of cots) {
    if (!c?.oportunidadId || !c.createdAt) continue;
    if (mesYm && !matchMes(c.createdAt)) continue;
    const op = opsById.get(c.oportunidadId);
    if (!op?.createdAt) continue;
    deltas.push(Math.max(0, horasEntre(op.createdAt, c.createdAt)));
  }
  const tiempoPromedioCotizacionHoras =
    deltas.length > 0 ? Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 100) / 100 : null;

  return { cerradasCount: cerradas.length, aceptadasCount: aceptadas, tasaConversionPct, tiempoPromedioCotizacionHoras };
}

export function reclamacionesYReprocesos(excepciones = [], osList = [], mesYm) {
  const reclamacionesMes = (Array.isArray(excepciones) ? excepciones : []).filter(
    (e) => e?.codigo === 'EX-04' && String(e.createdAt || '').startsWith(mesYm)
  ).length;
  const reprocesosMes = (Array.isArray(osList) ? osList : []).filter(
    (o) => String(o?.fechaReprocesoAt || '').startsWith(mesYm)
  ).length;
  const osCerradasMes = (Array.isArray(osList) ? osList : []).filter(
    (o) => o?.estado === '6_entregada_cerrada' && String(o.entregaDocumentalAt || o.updatedAt || '').startsWith(mesYm)
  ).length;
  const tasaReprocesoPct = osCerradasMes > 0 ? Math.round((reprocesosMes / osCerradasMes) * 10000) / 100 : 0;
  return { reclamacionesMes, reprocesosMes, osCerradasMes, tasaReprocesoPct };
}

export function calcularCycleTimeNeto(osList = []) {
  const valores = (Array.isArray(osList) ? osList : [])
    .filter((o) => ['5_liberada', '6_entregada_cerrada'].includes(o?.estado) && o?.fechaLiberacion && o?.createdAt)
    .map((o) => Math.max(0, horasEntre(o.createdAt, o.fechaLiberacion) - Math.max(0, toSafeNumber(o.horasPausadasSLA))))
    .sort((a, b) => a - b);

  const n = valores.length;
  if (n === 0) return { promedio: null, p90: null };
  const promedio = Math.round((valores.reduce((a, b) => a + b, 0) / n) * 100) / 100;
  const idx = Math.max(0, Math.ceil(0.9 * n) - 1);
  const p90 = Math.round(valores[idx] * 100) / 100;
  return { promedio, p90 };
}

// ---------------------------------------------------------------------------
// 3.1.9 Pulso Comercial
// ---------------------------------------------------------------------------

export function evaluarPulsoComercial(cot, eventos = [], nowMs = Date.now()) {
  if (!cot || cot.estado !== 'enviada' || !cot.fechaEnvio) return null;
  const evs = (Array.isArray(eventos) ? eventos : []).filter((e) => !cot.id || e?.cotizacionId === cot.id);
  const horasDesdeEnvio = horasEntre(cot.fechaEnvio, nowMs);
  const aperturas = evs.filter((e) => e.tipoEvento === 'apertura');
  const aperturasCount = aperturas.length > 0 ? aperturas.length : toSafeNumber(cot.aperturasCount);
  const aperturasUltimas24h = aperturas.filter((e) => horasEntre(e.createdAt, nowMs) <= 24).length;
  const descargasPdfCount = evs.filter((e) => e.tipoEvento === 'descarga_pdf').length || toSafeNumber(cot.descargasPdfCount);
  const dispositivosUnicosCount = evs.length > 0
    ? new Set(evs.map((e) => e.deviceFingerprintHash).filter(Boolean)).size
    : toSafeNumber(cot.dispositivosUnicosCount);

  let ultimaAperturaMs = cot.ultimaAperturaAt ? Date.parse(cot.ultimaAperturaAt) : NaN;
  for (const a of aperturas) {
    const t = Date.parse(a.createdAt);
    if (Number.isFinite(t) && (!Number.isFinite(ultimaAperturaMs) || t > ultimaAperturaMs)) {
      ultimaAperturaMs = t;
    }
  }
  const horasDesdeUltimaApertura = Number.isFinite(ultimaAperturaMs) ? (nowMs - ultimaAperturaMs) / 3600000 : Infinity;
  const validezDias = Math.max(0, toSafeNumber(cot.validezDias));
  const diasRestantesValidez = Math.ceil((Date.parse(cot.fechaEnvio) + validezDias * 86400000 - nowMs) / 86400000);

  if (diasRestantesValidez <= 3) return { estadoPulso: 'por_vencer', accionSugerida: 'alerta_expiracion', diasRestantesValidez };
  if (aperturasUltimas24h >= 2 || descargasPdfCount >= 1 || dispositivosUnicosCount >= 2) {
    return { estadoPulso: 'caliente', accionSugerida: 'urgente_llamar', diasRestantesValidez };
  }
  if (aperturasCount >= 1 && horasDesdeUltimaApertura >= 48) {
    return { estadoPulso: 'tibio', accionSugerida: 'seguimiento_suave', diasRestantesValidez };
  }
  if (aperturasCount === 0 && horasDesdeEnvio > 48) {
    return { estadoPulso: 'no_abierta', accionSugerida: 'reenviar_otro_canal', diasRestantesValidez };
  }
  return { estadoPulso: 'en_espera', accionSugerida: 'sin_accion', diasRestantesValidez };
}

// ---------------------------------------------------------------------------
// 3.1.10 Particionado Lotes Siigo (<= 500 filas, invoice-intact)
// ---------------------------------------------------------------------------

/**
 * Particiona documentos elegibles en lotes de máximo `maxFilas` (default 500) sin dividir un documento.
 * Excluye documentos que ya tengan `loteSiigoId` (idempotencia).
 * @param {Array<{ id: string, loteSiigoId?: string|null, filas: any[] }>} documentos
 * @param {number} [maxFilas=500]
 */
export function particionarLotesSiigo(documentos = [], maxFilas = 500) {
  const elegibles = (Array.isArray(documentos) ? documentos : []).filter((d) => d && !d.loteSiigoId);
  const lotes = [];
  let loteActual = { documentos: [], filas: [], totalFilas: 0 };

  for (const doc of elegibles) {
    const filasDoc = Array.isArray(doc.filas) ? doc.filas : [];
    if (filasDoc.length === 0) continue;
    if (filasDoc.length > maxFilas) {
      return { ok: false, error: 'FACTURA_EXCEDE_LIMITE_500', documentoId: doc.id, totalFilas: filasDoc.length, lotes: [] };
    }
    if (loteActual.totalFilas + filasDoc.length > maxFilas && loteActual.totalFilas > 0) {
      lotes.push(loteActual);
      loteActual = { documentos: [], filas: [], totalFilas: 0 };
    }
    loteActual.documentos.push(doc.id);
    loteActual.filas.push(...filasDoc);
    loteActual.totalFilas += filasDoc.length;
  }
  if (loteActual.totalFilas > 0) lotes.push(loteActual);
  return { ok: true, error: null, lotes };
}

export const SIIGO_FACTURA_VENTA_HEADERS = [
  'Tipo de comprobante',
  'Consecutivo',
  'Identificación tercero',
  'Sucursal',
  'Código centro/subcentro de costos',
  'Fecha de elaboración  ',
  'Sigla Moneda',
  'Tasa de cambio',
  'Nombre contacto',
  'Email Contacto',
  'Orden de compra',
  'Orden de entrega',
  'Fecha orden de entrega',
  'Código producto',
  'Descripción producto',
  'Identificación vendedor',
  'Código de Bodega',
  'Cantidad producto',
  'Valor unitario',
  'Valor Descuento',
  'Base AIU',
  'Identificación ingreso para terceros',
  'Código impuesto cargo',
  'Código impuesto cargo dos',
  'Código impuesto retención',
  'Código ReteICA',
  'Código ReteIVA',
  'Método de pago',
  'Código forma de pago',
  'Valor Forma de Pago',
  'Fecha Vencimiento',
  'Observaciones',
];

export function formatFechaSiigo(isoOrDate, addDays = 0) {
  const baseMs = isoOrDate ? Date.parse(String(isoOrDate).slice(0, 10) + 'T12:00:00Z') : Date.now();
  const safeMs = Number.isFinite(baseMs) ? baseMs + Number(addDays || 0) * 86400000 : Date.now();
  const d = new Date(safeMs);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Construye filas homologadas a la plantilla oficial de 32 columnas (A:AF) de Siigo Nube.
 */
export function buildSiigoFacturaVentaFilas({ doc = {}, cliente = null, params = {}, consecutivoNum = '', esHito = false } = {}) {
  const fechaBaseIso = String(doc.fechaLiberacion || doc.updatedAt || doc.createdAt || new Date().toISOString()).slice(0, 10);
  const fechaElab = formatFechaSiigo(fechaBaseIso, 0);
  const fechaEntrega = doc.fechaLiberacion ? formatFechaSiigo(doc.fechaLiberacion, 0) : '';
  const nitTercero = cleanTaxId(cliente?.nit || doc.clienteNit || '');
  const plazoDias = Number(doc.plazoPagoDias || 0);
  const esCredito = plazoDias > 0 || String(doc.condicionesPago || '').startsWith('credito');
  const metodoPago = esCredito ? 'Crédito' : 'Contado';
  const fechaVencimiento = esCredito ? formatFechaSiigo(fechaBaseIso, plazoDias > 0 ? plazoDias : 30) : '';
  const codigoFormaPago = esCredito
    ? String(params?.siigoFormasPagoMap?.credito || '')
    : String(params?.siigoFormasPagoMap?.contado || '');

  const rawItems = esHito
    ? [{ descripcion: doc.titulo || `Hito ${doc.consecutivoOS || doc.osId || ''}`, cantidad: 1, precioUnitarioCOP: Number(doc.montoHitoCOP) || 0, codigoProductoSiigo: doc.codigoProductoSiigo || '' }]
    : Array.isArray(doc.items) && doc.items.length > 0
      ? doc.items
      : [{ descripcion: doc.lineaNegocio || 'Servicio metrológico', cantidad: 1, precioUnitarioCOP: Number(doc.subtotalOSCOP ?? doc.totalOSCOP) || 0, codigoProductoSiigo: '' }];

  const totalDocCOP = Number(esHito ? doc.montoHitoCOP : doc.totalOSCOP) || 0;
  const descuentoTotalCOP = Math.max(0, Math.round(Number(doc.descuentoOSCOP || 0)));
  const sumaSubtotales = rawItems.reduce((acc, it) => acc + (Number(it.cantidad) || 1) * (Number(it.precioUnitarioCOP) || 0), 0);
  let descuentoAsignado = 0;

  return rawItems.map((it, idx) => {
    const cant = Number(it.cantidad) || 1;
    const vrUnit = Number(it.precioUnitarioCOP) || 0;
    const lineSub = cant * vrUnit;
    let descLinea = Number(it.valorDescuentoCOP || 0);
    if (descLinea === 0 && descuentoTotalCOP > 0 && sumaSubtotales > 0) {
      if (idx === rawItems.length - 1) {
        descLinea = Math.max(0, descuentoTotalCOP - descuentoAsignado);
      } else {
        descLinea = Math.round((descuentoTotalCOP * lineSub) / sumaSubtotales);
        descuentoAsignado += descLinea;
      }
    }

    return [
      String(params?.siigoTipoComprobanteFactura || ''),
      String(consecutivoNum ?? ''),
      nitTercero,
      String(cliente?.sucursalSiigo || ''),
      String(params?.siigoCentroCostoDefault || ''),
      fechaElab,
      'COP',
      '',
      String(cliente?.contactoPrincipal || doc.clienteNombre || ''),
      String(cliente?.correoFacturacion || cliente?.email || ''),
      String(doc.ordenCompraCliente || '').slice(0, 40),
      String(doc.consecutivoOS || doc.osId || '').slice(0, 40),
      fechaEntrega,
      String(it.codigoProductoSiigo || ''),
      String(it.descripcion || doc.lineaNegocio || '').slice(0, 500),
      String(params?.siigoVendedorIdentificacion || ''),
      '',
      cant,
      vrUnit,
      descLinea,
      '',
      '',
      Number(doc.ivaOSCOP || 0) > 0 || !esHito ? String(params?.siigoCodigoImpuestoIva || '') : '',
      '',
      '',
      '',
      '',
      metodoPago,
      codigoFormaPago,
      idx === 0 ? totalDocCOP : '',
      fechaVencimiento,
      String(doc.consecutivoOS ? `OS ${doc.consecutivoOS}` : doc.osId || ''),
    ];
  });
}

/**
 * Selecciona documentos elegibles (§3.1.10) y genera lotes partitionados <= 500 filas para Siigo Nube.
 */
export function generarLotesSiigo({ clientes = [], proveedores = [], ordenes = [], hitos = [], gastos = [], maxFilas = 500 } = {}) {
  const terceros = [
    ...(Array.isArray(clientes) ? clientes : []).filter((c) => c?.perfilFiscalCompleto === true && c.sincronizadoSiigo !== true),
    ...(Array.isArray(proveedores) ? proveedores : []).filter((p) => p?.nitProveedor && p.sincronizadoSiigo !== true),
  ];
  const facturasVenta = [
    ...(Array.isArray(ordenes) ? ordenes : []).filter(
      (o) => ['5_liberada', '6_entregada_cerrada'].includes(o?.estado) && !o.pendienteLegalizacionOC && !o.loteSiigoId && o.condicionesPago !== 'hitos'
    ),
    ...(Array.isArray(hitos) ? hitos : []).filter((h) => h?.estado === 'aprobado_cliente' && !h.loteSiigoId),
  ];
  const gastosComprobante = (Array.isArray(gastos) ? gastos : []).filter((g) => g?.estado === 'aprobado' && !g.loteSiigoId);

  return {
    terceros: particionarLotesSiigo(terceros, maxFilas),
    facturas_venta: particionarLotesSiigo(facturasVenta, maxFilas),
    gastos_comprobante: particionarLotesSiigo(gastosComprobante, maxFilas),
  };
}

// ---------------------------------------------------------------------------
// 3.2 Máquinas de Estado FSM (Oportunidad, Cotización, Orden de Servicio)
// ---------------------------------------------------------------------------

function tieneAutoridadDireccion({ rol, isSuperAdmin, isSuplenteGerenteActivo }) {
  return Boolean(isSuperAdmin) || rol === 'mjm_gerente' || (rol === 'mjm_admin' && Boolean(isSuplenteGerenteActivo));
}

export function canTransitionOportunidad({ oportunidad, destino, rol, isSuperAdmin = false, isSuplenteGerenteActivo = false, payload = {} }) {
  if (!oportunidad || !destino) return { allowed: false, reason: 'DATOS_INCOMPLETOS' };
  const origen = oportunidad.estado;
  if (origen === destino) return { allowed: true, reason: null };

  const esDir = tieneAutoridadDireccion({ rol, isSuperAdmin, isSuplenteGerenteActivo });
  const esAdminODir = esDir || rol === 'mjm_admin';
  if (!esAdminODir) return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };

  if (origen === 'captada' && destino === 'calificada') return { allowed: true, reason: null };
  if (origen === 'calificada' && destino === 'cotizada') {
    return String(payload.cotizacionId || oportunidad.cotizacionId || '').trim()
      ? { allowed: true, reason: null }
      : { allowed: false, reason: 'COTIZACION_REQUERIDA' };
  }
  if (origen === 'cotizada' && destino === 'aceptada') return { allowed: true, reason: null };
  if (['captada', 'calificada', 'cotizada'].includes(origen) && destino === 'perdida') {
    return String(payload.motivoCierrePerdida || '').trim()
      ? { allowed: true, reason: null }
      : { allowed: false, reason: 'MOTIVO_PERDIDA_REQUERIDO' };
  }
  return { allowed: false, reason: 'TRANSICION_INVALIDA' };
}

export function canTransitionCotizacion({
  cotizacion,
  destino,
  rol,
  isSuperAdmin = false,
  isSuplenteGerenteActivo = false,
  params = DEFAULT_ERP_PARAMETROS,
  nowMs = Date.now(),
}) {
  if (!cotizacion || !destino) return { allowed: false, reason: 'DATOS_INCOMPLETOS' };
  const origen = cotizacion.estado;
  if (origen === destino) return { allowed: true, reason: null };
  if (origen === 'aceptada') return { allowed: false, reason: 'COTIZACION_CONGELADA' };

  const esDir = tieneAutoridadDireccion({ rol, isSuperAdmin, isSuplenteGerenteActivo });
  const esAdmin = rol === 'mjm_admin';
  if (!esDir && !esAdmin) return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };

  if (origen === 'borrador' && destino === 'pendiente_aprobacion') return { allowed: true, reason: null };

  if (['borrador', 'pendiente_aprobacion'].includes(origen) && destino === 'enviada') {
    if (!cotizacion.hojaCosteo || !cotizacion.hojaCosteo.semaforoMargen) {
      return { allowed: false, reason: 'HOJA_COSTEO_REQUERIDA' };
    }
    const semaforo = cotizacion.hojaCosteo.semaforoMargen;
    const modoMacro = Boolean(cotizacion.hojaCosteo.modoNegociacionMacro);
    if (semaforo === 'rojo_bloqueado' && !String(cotizacion.hojaCosteo.justificacionSacrificioMargen || '').trim()) {
      return { allowed: false, reason: 'JUSTIFICACION_MARGEN_REQUERIDA' };
    }
    if (modoMacro && !String(cotizacion.hojaCosteo.motivoNegociacionMacro || '').trim()) {
      return { allowed: false, reason: 'MOTIVO_MACRO_REQUERIDO' };
    }
    if (esDir) return { allowed: true, reason: null };
    const umbral = toSafeNumber(params?.umbralDescuentoSinGerenciaPct);
    if (toSafeNumber(cotizacion.descuentoPct) <= umbral && semaforo === 'verde' && !modoMacro) {
      return { allowed: true, reason: null };
    }
    return { allowed: false, reason: 'REQUIERE_APROBACION_GERENCIA' };
  }

  if (origen === 'enviada' && ['borrador', 'aceptada', 'rechazada', 'vencida'].includes(destino)) {
    return { allowed: true, reason: null };
  }
  return { allowed: false, reason: 'TRANSICION_INVALIDA' };
}

export function canTransitionOS({
  os,
  destino,
  rol,
  isSuperAdmin = false,
  isSuplenteGerenteActivo = false,
  contexto = {},
}) {
  if (!os || !destino) return { allowed: false, reason: 'DATOS_INCOMPLETOS' };
  const origen = os.estado;
  if (origen === destino) return { allowed: true, reason: null };

  const esDir = tieneAutoridadDireccion({ rol, isSuperAdmin, isSuplenteGerenteActivo });
  const esMando = esDir || rol === 'mjm_admin';
  const nowMs = toSafeNumber(contexto.nowMs) || Date.now();

  if (origen === '1_apertura' && destino === '2_programada') {
    return esMando ? { allowed: true, reason: null } : { allowed: false, reason: 'ROL_NO_AUTORIZADO' };
  }

  if (origen === '2_programada' && destino === '3_en_ejecucion') {
    if (!esDir && !['mjm_admin', 'mjm_apoyo', 'mjm_asistente'].includes(rol)) {
      return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };
    }
    if (os.lineaNegocio === 'mantenimiento' && os.descargoMantenimientoFirmado !== true) {
      return { allowed: false, reason: 'DESCARGO_REQUERIDO' };
    }
    const magReq = contexto.magnitudRequerida || os.magnitudPrincipal || null;
    if (rol === 'mjm_apoyo' && (['calibracion', 'verificacion'].includes(os.lineaNegocio) || magReq)) {
      const comps = Array.isArray(contexto.competenciasMagnitudes) ? contexto.competenciasMagnitudes : [];
      if (!magReq || !comps.includes(magReq)) {
        return { allowed: false, reason: 'COMPETENCIA_NO_REGISTRADA' };
      }
    }
    if (os.esSubcontratada === true && contexto.proveedor) {
      const p = contexto.proveedor;
      if (!p.activo || p.estadoAprobacion === 'pendiente_aprobacion') {
        return { allowed: false, reason: 'ACREDITACION_PROVEEDOR_VENCIDA' };
      }
      if (p.nivelAcreditacion === 'acreditado_onac' && parseEndOfDayBogotaMs(p.acreditacionVigenciaHasta) < nowMs) {
        return { allowed: false, reason: 'ACREDITACION_PROVEEDOR_VENCIDA' };
      }
    }
    return { allowed: true, reason: null };
  }

  if (origen === '3_en_ejecucion' && destino === '4_pendiente_liberacion') {
    if (!esDir && !['mjm_admin', 'mjm_apoyo', 'mjm_asistente'].includes(rol)) {
      return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };
    }
    if (os.requiereIngresoEquipo) {
      const eqs = Array.isArray(contexto.equipos) ? contexto.equipos : [];
      if (eqs.length === 0 || eqs.some((e) => ['no_iniciado', 'en_proceso', 'novedad'].includes(e?.estadoEquipo))) {
        return { allowed: false, reason: 'EQUIPOS_INCOMPLETOS' };
      }
    }
    if (os.esSubcontratada === true && os.certificadoExternoRecibido !== true) {
      return { allowed: false, reason: 'CERTIFICADO_PROVEEDOR_PENDIENTE' };
    }
    return { allowed: true, reason: null };
  }

  if (origen === '4_pendiente_liberacion' && destino === '5_liberada') {
    if (!esDir) return { allowed: false, reason: 'LIBERACION_EXCLUSIVA_GERENTE' };
    if (os.osSinCotizacionPrevia && os.pendienteLegalizacionOC) {
      return { allowed: false, reason: 'PENDIENTE_LEGALIZACION_OC' };
    }
    if (['calibracion', 'verificacion'].includes(os.lineaNegocio)) {
      const ids = Array.isArray(os.patronesMjmIds) ? os.patronesMjmIds : [];
      if (ids.length === 0) return { allowed: false, reason: 'PATRONES_NO_DECLARADOS' };
      const patrones = Array.isArray(contexto.patrones) ? contexto.patrones : [];
      const faltante = ids.some((id) => !patrones.some((p) => p?.id === id));
      if (faltante) return { allowed: false, reason: 'PATRON_PROPIO_NO_ENCONTRADO' };
      const invalido = patrones.some((p) =>
        ids.includes(p.id) && ['Vencido', 'No Conforme', 'Fuera de Servicio', 'De Baja'].includes(p.estado)
      );
      if (invalido) return { allowed: false, reason: 'PATRON_PROPIO_VENCIDO' };
    }
    return { allowed: true, reason: null };
  }

  if (origen === '5_liberada' && destino === '6_entregada_cerrada') {
    if (!esDir && !['mjm_admin', 'mjm_asistente'].includes(rol)) {
      return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };
    }
    if (os.requierePagoPrevioEntrega && os.estadoPago !== 'pagado_total' && !contexto.excepcionPagoAprobada) {
      return { allowed: false, reason: 'PAGO_PENDIENTE_CONTRA_ENTREGA' };
    }
    return { allowed: true, reason: null };
  }

  if (['2_programada', '3_en_ejecucion', '4_pendiente_liberacion'].includes(origen) && destino === 'bloqueada_excepcion') {
    if (!esDir && !['mjm_admin', 'mjm_asistente', 'mjm_apoyo'].includes(rol)) {
      return { allowed: false, reason: 'ROL_NO_AUTORIZADO' };
    }
    return contexto.motivoBloqueo ? { allowed: true, reason: null } : { allowed: false, reason: 'MOTIVO_BLOQUEO_REQUERIDO' };
  }

  if (origen === 'bloqueada_excepcion' && destino === os.estadoPrevio) {
    if (!esDir) return { allowed: false, reason: 'SOLO_GERENCIA_DESBLOQUEA' };
    return contexto.excepcionResuelta ? { allowed: true, reason: null } : { allowed: false, reason: 'EXCEPCION_NO_RESUELTA' };
  }

  if (['5_liberada', '6_entregada_cerrada'].includes(origen) && destino === '3_en_ejecucion') {
    return esDir ? { allowed: true, reason: null } : { allowed: false, reason: 'REAPERTURA_EX04_EXCLUSIVA_GERENTE' };
  }

  if (['1_apertura', '2_programada', 'bloqueada_excepcion'].includes(origen) && destino === 'cancelada') {
    if (!esDir) return { allowed: false, reason: 'CANCELACION_EXCLUSIVA_GERENTE' };
    return String(contexto.motivoCancelacion || '').trim() ? { allowed: true, reason: null } : { allowed: false, reason: 'MOTIVO_CANCELACION_REQUERIDO' };
  }

  return { allowed: false, reason: 'TRANSICION_INVALIDA' };
}

/**
 * Aplica la mutación pura de reapertura EX-04 (§3.2).
 */
export function aplicarReprocesoEx04({ os, equipos = [], nowIso = new Date().toISOString() }) {
  if (!os) return { os: null, equipos: [] };
  const updatedOs = {
    ...os,
    estado: '3_en_ejecucion',
    reprocesosCount: toSafeNumber(os.reprocesosCount) + 1,
    fechaReprocesoAt: nowIso,
    liberadoPorUid: null,
    fechaLiberacion: null,
    firmaLiberacionHash: null,
    autorrevisadoDiferido: false,
    entregaFisicaAt: null,
    entregaDocumentalAt: null,
    actaEntregaNum: null,
  };
  const updatedEquipos = (Array.isArray(equipos) ? equipos : []).map((e) => ({
    ...e,
    estadoEquipo: 'en_proceso',
  }));
  return { os: updatedOs, equipos: updatedEquipos };
}

// ---------------------------------------------------------------------------
// 3.3 Motor Determinístico Misional (Watchdog Operativo en Tiempo Real)
// ---------------------------------------------------------------------------

export function evaluarWatchdogOperativo(snapshot = {}, params = DEFAULT_ERP_PARAMETROS, nowMs = Date.now()) {
  const alertas = [];
  const osList = Array.isArray(snapshot.ordenes) ? snapshot.ordenes : [];
  const remisiones = Array.isArray(snapshot.remisiones) ? snapshot.remisiones : [];
  const inventario = Array.isArray(snapshot.inventario) ? snapshot.inventario : [];
  const movimientosInv = Array.isArray(snapshot.movimientosInventario) ? snapshot.movimientosInventario : [];
  const movimientosCaja = Array.isArray(snapshot.movimientosCaja) ? snapshot.movimientosCaja : [];
  const patrones = Array.isArray(snapshot.patrones) ? snapshot.patrones : [];
  const lotesFallidos = Array.isArray(snapshot.lotesSiigoError) ? snapshot.lotesSiigoError : [];
  const hoyISO = new Date(nowMs - 5 * 3600000).toISOString().slice(0, 10);

  for (const os of osList) {
    if (isOsAtrasada(os, nowMs)) {
      alertas.push({ codigo: 'OS_ATRASADA_SLA', severidad: 'alta', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} supera su fecha de compromiso.` });
    }
    if (os.estado === '4_pendiente_liberacion') {
      alertas.push({ codigo: 'PENDIENTE_LIBERACION_GERENTE', severidad: 'alta', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} espera firma de liberación.` });
    }
    if (os.lineaNegocio === 'mantenimiento' && os.estado === '2_programada' && os.descargoMantenimientoFirmado !== true) {
      alertas.push({ codigo: 'MANTENIMIENTO_SIN_DESCARGO', severidad: 'media', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} requiere descargo firmado.` });
    }
    if (os.estado === '5_liberada' && os.requierePagoPrevioEntrega && os.estadoPago !== 'pagado_total') {
      alertas.push({ codigo: 'ENTREGA_RETENIDA_CARTERA', severidad: 'media', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} retenida por pago contra entrega.` });
    }
    if (os.estado === '5_liberada' && os.fechaLiberacion && horasEntre(os.fechaLiberacion, nowMs) / 24 > toSafeNumber(params.diasMaxCustodiaPostLiberacion ?? 15)) {
      alertas.push({ codigo: 'CUSTODIA_POST_LIBERACION', severidad: 'baja', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} lleva > ${params.diasMaxCustodiaPostLiberacion ?? 15} días sin retiro.` });
    }
    if (os.esSubcontratada && os.condicionPagoProveedor === 'anticipado_para_iniciar' && os.pagoProveedorEstado !== 'pagado') {
      alertas.push({ codigo: 'PAGO_ANTICIPADO_PROVEEDOR_REQUERIDO', severidad: 'alta', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} requiere pago anticipado al proveedor.` });
    }
    if (toSafeNumber(os.costoPresupuestadoCOP) > 0) {
      const { sumEgresosRealesOSCOP } = calcularMargenRealOS(os.id, movimientosCaja);
      const limite = os.costoPresupuestadoCOP * (1 + toSafeNumber(params.umbralDesviacionCostoPct ?? 10) / 100);
      if (sumEgresosRealesOSCOP > limite) {
        alertas.push({ codigo: 'DESVIACION_COSTO_OS', severidad: 'alta', entidad: 'erp_ordenes_servicio', entidadId: os.id, mensaje: `${os.consecutivoOS} supera el costo presupuestado.` });
      }
    }
  }

  for (const r of remisiones) {
    if (r.tipo === 'salida_subcontratacion' && r.fechaEstimadaRetorno && r.fechaEstimadaRetorno < hoyISO && !r.retornoRegistrado) {
      alertas.push({ codigo: 'EX02_RETORNO_VENCIDO', severidad: 'alta', entidad: 'erp_remisiones_logisticas', entidadId: r.id, mensaje: `${r.consecutivo} tiene retorno de subcontratación vencido.` });
    }
    if (r.tipo === 'retorno_subcontratacion' && r.certificadoExternoRecibido === false) {
      alertas.push({ codigo: 'CERTIFICADO_EXTERNO_RETENIDO_PAGO', severidad: 'alta', entidad: 'erp_remisiones_logisticas', entidadId: r.id, mensaje: `${r.consecutivo} retornó sin certificado externo por pago pendiente.` });
    }
    if (r.tipo === 'despacho_muestra_demo' && r.estadoDemo === 'en_demostracion' && r.fechaEstimadaRetorno && r.fechaEstimadaRetorno < hoyISO) {
      alertas.push({ codigo: 'MUESTRA_DEMO_VENCIDA', severidad: 'media', entidad: 'erp_remisiones_logisticas', entidadId: r.id, mensaje: `${r.consecutivo} en demostración superó su fecha de retorno.` });
    }
  }

  for (const item of inventario) {
    const pol = calcularPoliticaStock(item, movimientosInv, 90, nowMs);
    if (item.politicaReposicion === 'kanban_minmax' && pol.stockDisponible <= pol.puntoReorden) {
      alertas.push({ codigo: 'KANBAN_REPOSICION', severidad: 'media', entidad: 'erp_inventario_lab', entidadId: item.id, mensaje: `${item.descripcion} bajo punto de reorden.` });
    }
    if (pol.stockMaximoEfectivo > 0 && pol.stockDisponible > pol.stockMaximoEfectivo) {
      alertas.push({ codigo: 'SOBRESTOCK_INVENTARIO', severidad: 'baja', entidad: 'erp_inventario_lab', entidadId: item.id, mensaje: `${item.descripcion} supera stock máximo.` });
    }
  }

  const avisoPatronDias = toSafeNumber(params.diasAvisoPatronPropioMjm ?? 60);
  for (const p of patrones) {
    if (['Vencido', 'No Conforme', 'Fuera de Servicio'].includes(p.estado)) {
      alertas.push({ codigo: 'PATRON_PROPIO_NO_APTO', severidad: 'alta', entidad: 'inventario_metrologico', entidadId: p.id, mensaje: `Patrón propio ${p.nombre || p.codigoMJM || p.id} en estado ${p.estado}.` });
    } else if (p.proxima_calibracion) {
      const dias = (parseEndOfDayBogotaMs(p.proxima_calibracion) - nowMs) / 86400000;
      if (dias <= avisoPatronDias) {
        alertas.push({ codigo: 'PATRON_PROPIO_POR_VENCER', severidad: 'media', entidad: 'inventario_metrologico', entidadId: p.id, mensaje: `Patrón propio ${p.nombre || p.id} vence en <= ${avisoPatronDias} días.` });
      }
    }
  }

  for (const l of lotesFallidos) {
    alertas.push({ codigo: 'FACTURA_EXCEDE_LIMITE_500', severidad: 'alta', entidad: 'erp_lotes_siigo', entidadId: l.documentoId || l.id, mensaje: `Documento excede límite de 500 filas Siigo.` });
  }

  return alertas;
}
