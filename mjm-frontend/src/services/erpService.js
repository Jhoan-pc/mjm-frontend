import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { db, functions, storage } from '../config/firebase';
import {
  DEFAULT_ERP_PARAMETROS,
  LINEAS_CON_INGRESO_EQUIPO,
  aplicarIpcPadre,
  aplicarReprocesoEx04,
  calcularEstadoMovimientoCaja,
  calcularTotalesCotizacion,
  canTransitionCotizacion,
  canTransitionOS,
  canTransitionOportunidad,
  cleanTaxId,
  generarLotesSiigo,
  horasEntre,
  normalizeWhatsappE164,
} from '../utils/erpCore';

export const MJM_TENANT_ID = 'mjm-interno';

function erpCol(name) {
  return collection(db, 'tenants', MJM_TENANT_ID, name);
}

function erpDoc(name, id) {
  return doc(db, 'tenants', MJM_TENANT_ID, name, id);
}

function generateOpaqueToken(bytesLen = 32) {
  const arr = new Uint8Array(bytesLen);
  crypto.getRandomValues(arr);
  let bin = '';
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Lee e incrementa un contador atómico dentro de una `runTransaction` existente.
 * Respeta las reglas de `erp_counters/{tipo}` (`prefijo`, `valor`, `updatedAt`).
 */
export async function nextCounterInTx(tx, tipo, prefijoBase = tipo, includeYear = tipo === 'COT') {
  const ref = erpDoc('erp_counters', tipo);
  const snap = await tx.get(ref);
  const nowIso = new Date().toISOString();
  const year = new Date().getFullYear();

  if (!snap.exists()) {
    const valor = 1;
    tx.set(ref, { prefijo: prefijoBase, valor, updatedAt: nowIso });
    return includeYear
      ? `${prefijoBase}-${year}-${String(valor).padStart(4, '0')}`
      : `${prefijoBase}-${String(valor).padStart(4, '0')}`;
  }

  const prev = Number(snap.data()?.valor) || 0;
  const valor = prev + 1;
  tx.update(ref, { valor, updatedAt: nowIso });
  const pref = snap.data()?.prefijo || prefijoBase;
  return includeYear
    ? `${pref}-${year}-${String(valor).padStart(4, '0')}`
    : `${pref}-${String(valor).padStart(4, '0')}`;
}

export async function getErpParametros() {
  const snap = await getDoc(erpDoc('erp_config', 'parametros'));
  if (!snap.exists()) return { ...DEFAULT_ERP_PARAMETROS };
  return { ...DEFAULT_ERP_PARAMETROS, ...snap.data() };
}

export async function saveErpParametros(patch) {
  const nowIso = new Date().toISOString();
  await setDoc(erpDoc('erp_config', 'parametros'), { ...patch, updatedAt: nowIso }, { merge: true });
}

// ---------------------------------------------------------------------------
// M1 · Clientes ERP, Shadow Tenants & Accesos
// ---------------------------------------------------------------------------

export function isPerfilFiscalCompleto(c = {}) {
  return Boolean(
    String(c.nit || '').trim() &&
      String(c.direccionFacturacion || '').trim() &&
      String(c.regimenTributario || '').trim() &&
      String(c.responsabilidadFiscal || '').trim() &&
      String(c.correoFacturacion || '').trim()
  );
}

export async function saveClienteErp(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const rawWa = String(payload.whatsappE164 || '').trim();
  const waRes = rawWa ? normalizeWhatsappE164(rawWa) : { valid: true, e164: '' };
  if (!waRes.valid) {
    throw new Error('WhatsApp E.164 inválido. Usa formato +573001234567.');
  }
  const clean = {
    razonSocial: String(payload.razonSocial || '').trim(),
    siglas: String(payload.siglas || '').trim(),
    nit: cleanTaxId(payload.nit || ''),
    contactoPrincipal: String(payload.contactoPrincipal || '').trim(),
    cargoContacto: String(payload.cargoContacto || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    telefono: String(payload.telefono || '').trim(),
    whatsappE164: waRes.e164,
    direccion: String(payload.direccion || '').trim(),
    ciudad: String(payload.ciudad || '').trim(),
    direccionFacturacion: String(payload.direccionFacturacion || '').trim(),
    regimenTributario: String(payload.regimenTributario || '').trim(),
    responsabilidadFiscal: String(payload.responsabilidadFiscal || '').trim(),
    correoFacturacion: String(payload.correoFacturacion || '').trim().toLowerCase(),
    tipoRelacion: payload.tipoRelacion || 'prospecto',
    clientTenantId: payload.clientTenantId || null,
    desactivarAvisoAutomatico: Boolean(payload.desactivarAvisoAutomatico),
    sincronizadoSiigo: Boolean(payload.sincronizadoSiigo),
    updatedAt: nowIso,
  };
  clean.perfilFiscalCompleto = isPerfilFiscalCompleto(clean);

  if (existingId) {
    await updateDoc(erpDoc('erp_clientes', existingId), clean);
    return existingId;
  }
  const ref = doc(erpCol('erp_clientes'));
  await setDoc(ref, { ...clean, origenMigracion: 'manual', createdAt: nowIso });
  return ref.id;
}

export async function createShadowTenantRemote({ slug, nombreEmpresa, nit = '' }) {
  const fn = httpsCallable(functions, 'createShadowTenant');
  const res = await fn({ slug, nombreEmpresa, nit });
  return res.data;
}

export async function provisionErpUserRemote(payload) {
  const fn = httpsCallable(functions, 'provisionErpUser');
  const res = await fn(payload);
  return res.data;
}

export async function revokeUserSessionRemote(targetUid) {
  const fn = httpsCallable(functions, 'revokeUserSession');
  const res = await fn({ targetUid });
  return res.data;
}

export async function activateShadowTenantToSaas(tenantId) {
  await updateDoc(doc(db, 'tenants', tenantId), {
    estadoSuscripcion: 'activo_saas',
    suscripcion_activa: true,
    updatedAt: new Date().toISOString(),
  });
}

// ---------------------------------------------------------------------------
// M1 · Oportunidades Comerciales
// ---------------------------------------------------------------------------

export async function createOportunidad(payload, uid) {
  const nowIso = new Date().toISOString();
  const ref = doc(erpCol('erp_oportunidades'));
  await setDoc(ref, {
    clienteId: payload.clienteId,
    clienteNombre: String(payload.clienteNombre || '').trim(),
    lineaNegocio: payload.lineaNegocio || 'calibracion',
    origen: payload.origen || 'correo',
    estado: 'captada',
    responsableUid: payload.responsableUid || uid,
    fechaProximaAccion: payload.fechaProximaAccion || nowIso.slice(0, 10),
    valorEstimadoCOP: Math.max(0, Number(payload.valorEstimadoCOP) || 0),
    notas: String(payload.notas || '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return ref.id;
}

export async function transitionOportunidadRemote({ oportunidad, destino, rol, isSuperAdmin, isSuplenteGerenteActivo, payload = {} }) {
  const check = canTransitionOportunidad({
    oportunidad,
    destino,
    rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
    payload,
  });
  if (!check.allowed) throw new Error(check.reason || 'TRANSICION_NO_PERMITIDA');

  const patch = {
    estado: destino,
    updatedAt: new Date().toISOString(),
    ...(payload.cotizacionId ? { cotizacionId: payload.cotizacionId } : {}),
    ...(payload.motivoCierrePerdida ? { motivoCierrePerdida: String(payload.motivoCierrePerdida).trim() } : {}),
    ...(payload.fechaProximaAccion ? { fechaProximaAccion: payload.fechaProximaAccion } : {}),
  };
  await updateDoc(erpDoc('erp_oportunidades', oportunidad.id), patch);
}

// ---------------------------------------------------------------------------
// M2.0 · Catálogo Maestro Padre → Hijo + Ajuste IPC
// ---------------------------------------------------------------------------

export async function saveServicioPadre(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    tipo: 'padre',
    lineaNegocio: payload.lineaNegocio,
    nombre: String(payload.nombre || '').trim(),
    precioBasePadreCOP: Math.max(0, Math.round(Number(payload.precioBasePadreCOP) || 0)),
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_catalogo_servicios', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_catalogo_servicios'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function saveServicioHijo(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    tipo: 'hijo',
    padreId: payload.padreId,
    lineaNegocio: payload.lineaNegocio,
    nombre: String(payload.nombre || '').trim(),
    unidad: String(payload.unidad || 'equipo').trim(),
    modoPricing: payload.modoPricing === 'precio_fijo' ? 'precio_fijo' : 'herencia_pct',
    desviacionPct: Number(payload.desviacionPct) || 0,
    precioHijoCOP: Math.max(0, Math.round(Number(payload.precioHijoCOP) || 0)),
    tarifaCongelada: Boolean(payload.tarifaCongelada),
    costoBaseEstCOP: Math.max(0, Math.round(Number(payload.costoBaseEstCOP) || 0)),
    codigoProductoSiigo: String(payload.codigoProductoSiigo || '').trim(),
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_catalogo_servicios', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_catalogo_servicios'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function applyAnnualIpcToPadre(padre, hijos, ipcPct) {
  const res = aplicarIpcPadre(padre, hijos, ipcPct);
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(erpDoc('erp_catalogo_servicios', padre.id), {
    precioBasePadreCOP: res.padre.precioBasePadreCOP,
    updatedAt: nowIso,
  });
  for (const h of res.hijos) {
    batch.update(erpDoc('erp_catalogo_servicios', h.id), {
      precioHijoCOP: h.precioHijoCOP,
      updatedAt: nowIso,
    });
  }
  await batch.commit();
  return res;
}

// ---------------------------------------------------------------------------
// M2 · Cotizaciones Versionadas & Aceptación Atómica → OS
// ---------------------------------------------------------------------------

export async function createCotizacionBorrador({ payload, uid, params = null }) {
  const nowIso = new Date().toISOString();
  const totales = calcularTotalesCotizacion({
    items: payload.items || [],
    descuentoPct: payload.descuentoPct || 0,
    ivaPct: payload.ivaPct ?? 19,
    condicionesPago: payload.condicionesPago || 'contado',
    hojaCosteo: payload.hojaCosteo || null,
  }, params || undefined);

  const cotRef = doc(erpCol('erp_cotizaciones'));
  let consecutivo = '';

  await runTransaction(db, async (tx) => {
    consecutivo = await nextCounterInTx(tx, 'COT', 'COT');
    const docData = {
      consecutivo,
      versionActual: 1,
      historialVersiones: [],
      oportunidadId: payload.oportunidadId || null,
      clienteId: payload.clienteId,
      clienteNombre: String(payload.clienteNombre || '').trim(),
      contacto: String(payload.contacto || '').trim(),
      lineaPrincipal: payload.lineaPrincipal || 'calibracion',
      items: payload.items || [],
      subtotalCOP: totales.subtotalCOP,
      descuentoPct: Math.max(0, Math.min(100, Number(payload.descuentoPct) || 0)),
      valorDescuentoCOP: totales.valorDescuentoCOP,
      baseNetaCOP: totales.baseNetaCOP,
      ivaPct: Number(payload.ivaPct) === 0 ? 0 : 19,
      ivaCOP: totales.ivaCOP,
      totalCOP: totales.totalCOP,
      costoEstimadoCOP: totales.costoTotalCOP ?? 0,
      margenEstimadoPct: totales.margenEstimadoPct,
      hojaCosteo: payload.hojaCosteo || null,
      validezDias: Math.max(1, Number(payload.validezDias) || 15),
      condicionesPago: payload.condicionesPago || 'contado',
      requierePagoPrevioEntrega: Boolean(payload.requierePagoPrevioEntrega),
      notas: String(payload.notas || '').trim(),
      estado: 'borrador',
      creadaPorUid: uid,
      aperturasCount: 0,
      descargasPdfCount: 0,
      dispositivosUnicosCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    tx.set(cotRef, docData);

    if (payload.oportunidadId) {
      const opRef = erpDoc('erp_oportunidades', payload.oportunidadId);
      const opSnap = await tx.get(opRef);
      const opPatch = {
        cotizacionId: cotRef.id,
        valorEstimadoCOP: totales.totalCOP,
        updatedAt: nowIso,
      };
      if (opSnap.exists() && ['captada', 'calificada'].includes(opSnap.data()?.estado)) {
        opPatch.estado = 'cotizada';
      }
      tx.update(opRef, opPatch);
    }
  });

  return { id: cotRef.id, consecutivo };
}

export async function updateCotizacionDraft(cotId, payload, params = null) {
  const nowIso = new Date().toISOString();
  const totales = calcularTotalesCotizacion({
    items: payload.items || [],
    descuentoPct: payload.descuentoPct || 0,
    ivaPct: payload.ivaPct ?? 19,
    condicionesPago: payload.condicionesPago || 'contado',
    hojaCosteo: payload.hojaCosteo || null,
  }, params || undefined);

  const cotRef = erpDoc('erp_cotizaciones', cotId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(cotRef);
    if (!snap.exists()) throw new Error('COTIZACION_NO_EXISTE');
    const current = snap.data();
    if (['aceptada', 'enviada', 'rechazada', 'vencida'].includes(current.estado)) {
      throw new Error(`No es posible editar una cotización en estado ${current.estado}.`);
    }
    tx.update(cotRef, {
      lineaPrincipal: payload.lineaPrincipal || 'calibracion',
      items: payload.items || [],
      subtotalCOP: totales.subtotalCOP,
      descuentoPct: Math.max(0, Math.min(100, Number(payload.descuentoPct) || 0)),
      valorDescuentoCOP: totales.valorDescuentoCOP,
      baseNetaCOP: totales.baseNetaCOP,
      ivaPct: Number(payload.ivaPct) === 0 ? 0 : 19,
      ivaCOP: totales.ivaCOP,
      totalCOP: totales.totalCOP,
      costoEstimadoCOP: totales.costoTotalCOP ?? 0,
      margenEstimadoPct: totales.margenEstimadoPct,
      hojaCosteo: payload.hojaCosteo || null,
      validezDias: Math.max(1, Number(payload.validezDias) || 15),
      condicionesPago: payload.condicionesPago || 'contado',
      requierePagoPrevioEntrega: Boolean(payload.requierePagoPrevioEntrega),
      notas: String(payload.notas || '').trim(),
      updatedAt: nowIso,
    });
  });
}

export async function transitionCotizacionRemote({
  cotizacion,
  destino,
  rol,
  uid,
  isSuperAdmin,
  isSuplenteGerenteActivo,
  params,
  motivoAjuste = 'Nueva versión en negociación',
}) {
  const check = canTransitionCotizacion({
    cotizacion,
    destino,
    rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
    params,
  });
  if (!check.allowed) throw new Error(check.reason || 'TRANSICION_COTIZACION_DENEGADA');

  const nowIso = new Date().toISOString();
  const patch = { estado: destino, updatedAt: nowIso };

  if (destino === 'enviada') {
    patch.fechaEnvio = nowIso;
    patch.aprobadaPorUid = uid;
    patch.fechaAprobacion = nowIso;
    patch.tokenPublicoOferta = generateOpaqueToken(32);
  } else if (cotizacion.estado === 'enviada' && destino === 'borrador') {
    const snapshot = {
      version: cotizacion.versionActual || 1,
      items: cotizacion.items || [],
      hojaCosteo: cotizacion.hojaCosteo || null,
      subtotalCOP: cotizacion.subtotalCOP || 0,
      descuentoPct: cotizacion.descuentoPct || 0,
      valorDescuentoCOP: cotizacion.valorDescuentoCOP || 0,
      ivaCOP: cotizacion.ivaCOP || 0,
      totalCOP: cotizacion.totalCOP || 0,
      margenEstimadoPct: cotizacion.margenEstimadoPct || 0,
      motivoAjuste: String(motivoAjuste || 'Ajuste comercial').trim(),
      emitidoPorUid: uid,
      emitidoAt: nowIso,
    };
    patch.historialVersiones = [...(cotizacion.historialVersiones || []), snapshot];
    patch.versionActual = (cotizacion.versionActual || 1) + 1;
    patch.tokenPublicoOferta = generateOpaqueToken(32);
    patch.aceptacionDocumentoUrl = null;
    patch.aceptacionNombreFirmante = null;
    patch.aceptacionOrdenCompraNum = null;
    patch.aperturasCount = 0;
    patch.descargasPdfCount = 0;
    patch.dispositivosUnicosCount = 0;
    patch.ultimaAperturaAt = null;
  }

  await updateDoc(erpDoc('erp_cotizaciones', cotizacion.id), patch);
  return patch;
}

/**
 * Transacción atómica: acepta cotización, pasa oportunidad a 'aceptada' (si existe)
 * y crea la Orden de Servicio (OS-YYYY-NNNN) en `1_apertura`.
 */
export async function acceptCotizacionAndCreateOS({
  cotizacion,
  cliente,
  uid,
  rol,
  isSuperAdmin,
  isSuplenteGerenteActivo,
  params,
  fechaCompromiso,
}) {
  const check = canTransitionCotizacion({
    cotizacion,
    destino: 'aceptada',
    rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
    params,
  });
  if (!check.allowed) throw new Error(check.reason || 'NO_AUTORIZADO_ACEPTAR');

  const nowIso = new Date().toISOString();
  const osRef = doc(erpCol('erp_ordenes_servicio'));
  let consecutivoOS = '';

  await runTransaction(db, async (tx) => {
    const cotRef = erpDoc('erp_cotizaciones', cotizacion.id);
    const cotSnap = await tx.get(cotRef);
    if (!cotSnap.exists()) throw new Error('COTIZACION_NO_ENCONTRADA');
    if (cotSnap.data()?.estado === 'aceptada') throw new Error('COTIZACION_YA_ACEPTADA');

    const opRef = cotizacion.oportunidadId ? erpDoc('erp_oportunidades', cotizacion.oportunidadId) : null;
    const opSnap = opRef ? await tx.get(opRef) : null;

    consecutivoOS = await nextCounterInTx(tx, 'OS', 'OS', false);

    tx.update(cotRef, {
      estado: 'aceptada',
      osId: osRef.id,
      aprobadaPorUid: uid,
      fechaAprobacion: cotizacion.fechaAprobacion || nowIso,
      updatedAt: nowIso,
    });

    if (opRef && opSnap?.exists()) {
      tx.update(opRef, {
        estado: 'aceptada',
        osId: osRef.id,
        updatedAt: nowIso,
      });
    }

    const linea = cotizacion.lineaPrincipal || 'calibracion';
    const plazoPagoDias = cotizacion.condicionesPago === 'credito_60'
      ? 60
      : cotizacion.condicionesPago === 'credito_30'
      ? 30
      : Number(cotizacion.hojaCosteo?.plazoPagoDias ?? 0);
    const fechaCompromisoFinal = fechaCompromiso || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const baseNetaOS = Math.max(0, Number(cotizacion.baseNetaCOP) || 0);
    const totalOS = Math.max(0, Number(cotizacion.totalCOP) || 0);

    const osPayload = {
      consecutivoOS,
      cotizacionId: cotizacion.id,
      clienteId: cotizacion.clienteId,
      clienteNombre: cotizacion.clienteNombre || cliente?.razonSocial || '',
      clientTenantId: cliente?.clientTenantId || null,
      lineaNegocio: linea,
      requiereIngresoEquipo: LINEAS_CON_INGRESO_EQUIPO.has(linea),
      estado: '1_apertura',
      prioridad: 'media',
      items: cotizacion.items || [],
      subtotalOSCOP: Math.max(0, Number(cotizacion.subtotalCOP) || 0),
      descuentoOSCOP: Math.max(0, Number(cotizacion.valorDescuentoCOP) || 0),
      baseNetaOSCOP: baseNetaOS,
      ivaOSCOP: Math.max(0, Number(cotizacion.ivaCOP) || 0),
      totalOSCOP: totalOS,
      costoPresupuestadoCOP: Math.max(
        0,
        Number(cotizacion.hojaCosteo?.costoTotalPresupuestadoCOP ?? cotizacion.costoEstimadoCOP) || 0
      ),
      condicionesPago: cotizacion.condicionesPago || 'contado',
      plazoPagoDias,
      requierePagoPrevioEntrega: Boolean(cotizacion.requierePagoPrevioEntrega),
      estadoPago: 'pendiente',
      tokenPublicoEstado: generateOpaqueToken(32),
      fechaCompromiso: fechaCompromisoFinal,
      horasPausadasSLA: 0,
      reprocesosCount: 0,
      patronesMjmIds: [],
      osSinCotizacionPrevia: false,
      pendienteLegalizacionOC: false,
      esUrgente: false,
      esSubcontratada: false,
      createdByUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(osRef, osPayload);

    if (cotizacion.condicionesPago !== 'hitos' && totalOS > 0) {
      const fechaEsperada = new Date(Date.parse(fechaCompromisoFinal) + plazoPagoDias * 86400000).toISOString().slice(0, 10);
      const movRef = doc(erpCol('erp_movimientos_caja'));
      tx.set(movRef, {
        tipo: 'ingreso_factura',
        osId: osRef.id,
        consecutivoOS,
        clienteId: cotizacion.clienteId,
        clienteNombre: cotizacion.clienteNombre || cliente?.razonSocial || '',
        concepto: `Facturación proyectada ${consecutivoOS}`,
        baseGravableExIvaCOP: baseNetaOS,
        montoEsperadoCOP: totalOS,
        montoPagadoCOP: 0,
        saldoPendienteCOP: totalOS,
        estado: 'proyectado',
        fechaEsperada,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  return { osId: osRef.id, consecutivoOS };
}

function getPublicOfferFingerprint() {
  try {
    const key = 'mjm_offer_fp';
    let fp = localStorage.getItem(key);
    if (!fp) {
      fp = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `fp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, fp);
    }
    return fp.slice(0, 64);
  } catch (err) {
    console.warn('[erpService] No se pudo leer fingerprint local:', err?.message || err);
    return 'anon';
  }
}

export async function fetchPublicOfferRemote(token, tipoEvento = 'apertura', deviceFingerprintHash) {
  const fn = httpsCallable(functions, 'getPublicOfferAndRecordEvent');
  const fp = deviceFingerprintHash || getPublicOfferFingerprint();
  const res = await fn({ token, tipoEvento, deviceFingerprintHash: fp });
  return res.data;
}

export async function uploadPublicQuoteAcceptanceRemote(payload) {
  const fn = httpsCallable(functions, 'uploadPublicQuoteAcceptance');
  const res = await fn(payload);
  return res.data;
}

// ---------------------------------------------------------------------------
// Hito 3 · Storage ERP, Órdenes de Servicio, Laboratorio M4/M4.1, M5 & M6
// ---------------------------------------------------------------------------

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function uploadErpFile(area, docId, file) {
  const safeName = String(file.name || 'archivo.bin').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `tenants/${MJM_TENANT_ID}/erp/${area}/${docId}/${Date.now()}_${safeName}`;
  const r = storageRef(storage, path);
  await uploadBytes(r, file, { contentType: file.type || 'application/octet-stream' });
  const url = await getDownloadURL(r);
  return { storagePath: path, url };
}

export async function transitionOrdenServicioRemote({
  os,
  destino,
  rol,
  uid,
  isSuperAdmin = false,
  isSuplenteGerenteActivo = false,
  contexto = {},
}) {
  const check = canTransitionOS({ os, destino, rol, isSuperAdmin, isSuplenteGerenteActivo, contexto });
  if (!check.allowed) throw new Error(check.reason || 'TRANSICION_OS_DENEGADA');

  const nowIso = new Date().toISOString();

  // EX-04 Reapertura atómica
  if (['5_liberada', '6_entregada_cerrada'].includes(os.estado) && destino === '3_en_ejecucion') {
    const eqSnap = await getDocs(query(erpCol('erp_equipos_os'), where('osId', '==', os.id)));
    const eqIds = eqSnap.docs.map((d) => d.id);
    const osRef = erpDoc('erp_ordenes_servicio', os.id);
    return runTransaction(db, async (tx) => {
      const osSnap = await tx.get(osRef);
      if (!osSnap.exists()) throw new Error('OS_NO_EXISTE');
      const liveOs = { id: os.id, ...osSnap.data() };
      const liveEqs = [];
      for (const eqId of eqIds) {
        const es = await tx.get(erpDoc('erp_equipos_os', eqId));
        if (es.exists()) liveEqs.push({ id: eqId, ...es.data() });
      }
      if (!['5_liberada', '6_entregada_cerrada'].includes(liveOs.estado)) {
        throw new Error('REAPERTURA_EX04_NO_PERMITIDA');
      }
      const { os: nextOs, equipos: nextEqs } = aplicarReprocesoEx04({ os: liveOs, equipos: liveEqs, nowIso });
      tx.update(osRef, {
        estado: nextOs.estado,
        reprocesosCount: nextOs.reprocesosCount,
        fechaReprocesoAt: nextOs.fechaReprocesoAt,
        liberadoPorUid: null,
        fechaLiberacion: null,
        firmaLiberacionHash: null,
        autorrevisadoDiferido: false,
        entregaFisicaAt: null,
        entregaDocumentalAt: null,
        actaEntregaNum: null,
        updatedAt: nowIso,
      });
      nextEqs.forEach((e) => {
        tx.update(erpDoc('erp_equipos_os', e.id), {
          estadoEquipo: 'en_proceso',
          certificadoUrl: null,
          certificadoStoragePath: null,
          lastSyncKey: null,
          updatedAt: nowIso,
        });
      });
      tx.set(doc(erpCol('erp_excepciones')), {
        osId: os.id,
        consecutivoOS: liveOs.consecutivoOS || os.consecutivoOS || null,
        codigo: 'EX-04',
        tipo: 'EX-04',
        estado: 'abierta',
        bloqueaOS: false,
        descripcion: 'Reapertura post-liberación (EX-04)',
        registradoPorUid: uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return nextOs;
    });
  }

  const patch = { estado: destino, updatedAt: nowIso };

  if (destino === '3_en_ejecucion' && rol === 'mjm_apoyo') {
    patch.ejecutadoPorUid = uid;
  }
  if (destino === 'bloqueada_excepcion') {
    patch.estadoPrevio = os.estado;
    patch.motivoBloqueo = String(contexto.motivoBloqueo || 'Excepción operativa').trim();
    patch.bloqueadaDesdeAt = nowIso;
  }
  if (os.estado === 'bloqueada_excepcion' && destino === os.estadoPrevio) {
    const pausadas = os.bloqueadaDesdeAt ? Math.max(0, horasEntre(os.bloqueadaDesdeAt, nowIso)) : 0;
    patch.horasPausadasSLA = Math.round(((Number(os.horasPausadasSLA) || 0) + pausadas) * 100) / 100;
    patch.bloqueadaDesdeAt = null;
    patch.motivoBloqueo = null;
  }
  if (destino === '5_liberada') {
    const firmaData = String(contexto.firmaCanvasDataUrl || '').trim();
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]{100,}$/.test(firmaData)) {
      throw new Error('FIRMA_DIGITAL_OBLIGATORIA: Se requiere firma digital manuscrita PNG válida en pantalla.');
    }
    patch.liberadoPorUid = uid;
    patch.fechaLiberacion = nowIso;
    patch.firmaLiberacionHash = await sha256Hex(`${os.id}|${uid}|${nowIso}|${firmaData}`);
    patch.autorrevisadoDiferido = Boolean(os.ejecutadoPorUid && os.ejecutadoPorUid === uid);
    if (Array.isArray(os.patronesMjmIds)) patch.patronesMjmIds = os.patronesMjmIds;
  }
  if (destino === '6_entregada_cerrada') {
    patch.entregaFisicaAt = nowIso;
    patch.entregaDocumentalAt = nowIso;
  }

  if (destino === '5_liberada') {
    let eqIds = Array.isArray(contexto.equipos) ? contexto.equipos.map((e) => e.id).filter(Boolean) : [];
    if (eqIds.length === 0) {
      const eqSnap = await getDocs(query(erpCol('erp_equipos_os'), where('osId', '==', os.id)));
      eqIds = eqSnap.docs.map((d) => d.id);
    }
    const osRef = erpDoc('erp_ordenes_servicio', os.id);
    await runTransaction(db, async (tx) => {
      const osSnap = await tx.get(osRef);
      if (!osSnap.exists()) throw new Error('OS_NO_EXISTE');
      const liveOs = osSnap.data();
      if (liveOs.estado !== '4_pendiente_liberacion') {
        throw new Error('LIBERACION_NO_PERMITIDA: La orden ya no está pendiente de liberación.');
      }
      if (liveOs.pendienteLegalizacionOC) {
        throw new Error('OC_PENDIENTE_LEGALIZACION: Legaliza la Orden de Compra antes de liberar.');
      }
      const nextPatch = {
        ...patch,
        autorrevisadoDiferido: Boolean(liveOs.ejecutadoPorUid && liveOs.ejecutadoPorUid === uid),
      };
      tx.update(osRef, nextPatch);
      eqIds.forEach((eqId) => {
        tx.update(erpDoc('erp_equipos_os', eqId), { estadoEquipo: 'liberado', updatedAt: nowIso });
      });
      patch.autorrevisadoDiferido = nextPatch.autorrevisadoDiferido;
    });
    return patch;
  }

  await updateDoc(erpDoc('erp_ordenes_servicio', os.id), patch);
  return patch;
}

export async function legalizarOrdenSinCotizacionTx({ osId, cotizacionId, ordenCompraCliente }) {
  const cotId = String(cotizacionId || '').trim();
  const oc = String(ordenCompraCliente || '').trim();
  if (!cotId || !oc) {
    throw new Error('LEGALIZACION_INCOMPLETA: Debes vincular cotización aprobada y número de Orden de Compra.');
  }
  const nowIso = new Date().toISOString();
  const osRef = erpDoc('erp_ordenes_servicio', osId);
  const cotRef = erpDoc('erp_cotizaciones', cotId);
  await runTransaction(db, async (tx) => {
    const [osSnap, cotSnap] = await Promise.all([tx.get(osRef), tx.get(cotRef)]);
    if (!osSnap.exists()) throw new Error('OS_NO_EXISTE');
    if (!cotSnap.exists()) throw new Error('COTIZACION_NO_EXISTE');
    const osData = osSnap.data();
    const cot = cotSnap.data();
    if (!osData.pendienteLegalizacionOC) {
      throw new Error('ORDEN_YA_LEGALIZADA');
    }
    if (!['aceptada', 'enviada'].includes(cot.estado)) {
      throw new Error('COTIZACION_NO_VIGENTE_PARA_LEGALIZAR');
    }
    if (osData.clienteId && (!cot.clienteId || cot.clienteId !== osData.clienteId)) {
      throw new Error('CLIENTE_MISMATCH_OC: La cotización no pertenece al cliente de esta orden.');
    }
    tx.update(osRef, {
      cotizacionId: cotId,
      ordenCompraCliente: oc,
      items: cot.items ?? osData.items ?? [],
      subtotalOSCOP: Number(cot.subtotalCOP ?? osData.subtotalOSCOP ?? 0),
      descuentoOSCOP: Number(cot.valorDescuentoCOP ?? 0),
      baseNetaOSCOP: Number(cot.baseNetaCOP ?? 0),
      ivaOSCOP: Number(cot.ivaCOP ?? 0),
      totalOSCOP: Number(cot.totalCOP ?? osData.totalOSCOP ?? 0),
      costoPresupuestadoCOP: Number(cot.hojaCosteo?.costoTotalPresupuestadoCOP ?? cot.costoEstimadoCOP ?? 0),
      pendienteLegalizacionOC: false,
      updatedAt: nowIso,
    });
  });
}

export async function blockExcepcionAndMoveTx({ os, codigo, descripcion, uid, rol, isSuperAdmin, isSuplenteGerenteActivo }) {
  const motivo = `${codigo}: ${String(descripcion || '').trim()}`;
  const check = canTransitionOS({
    os,
    destino: 'bloqueada_excepcion',
    rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
    contexto: { motivoBloqueo: motivo },
  });
  if (!check.allowed) throw new Error(check.reason || 'TRANSICION_OS_DENEGADA');
  const nowIso = new Date().toISOString();
  const exRef = doc(erpCol('erp_excepciones'));
  const osRef = erpDoc('erp_ordenes_servicio', os.id);
  await runTransaction(db, async (tx) => {
    const osSnap = await tx.get(osRef);
    if (!osSnap.exists()) throw new Error('OS_NO_EXISTE');
    const liveOs = osSnap.data();
    if (!['2_programada', '3_en_ejecucion', '4_pendiente_liberacion'].includes(liveOs.estado)) {
      throw new Error('BLOQUEO_EXCEPCION_NO_PERMITIDO');
    }
    tx.set(exRef, {
      id: exRef.id,
      osId: os.id,
      consecutivoOS: liveOs.consecutivoOS || os.consecutivoOS,
      codigo,
      descripcion: String(descripcion || '').trim(),
      bloqueaOS: true,
      estado: 'abierta',
      reportadoPorUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    tx.update(osRef, {
      estado: 'bloqueada_excepcion',
      estadoPrevio: liveOs.estado,
      motivoBloqueo: motivo,
      bloqueadaDesdeAt: nowIso,
      updatedAt: nowIso,
    });
  });
  return exRef.id;
}

export async function resolveExcepcionAndUnblockTx({ os, exId, uid, rol, isSuperAdmin, isSuplenteGerenteActivo, nota = 'Resuelta desde Órdenes' }) {
  const check = canTransitionOS({
    os,
    destino: os.estadoPrevio,
    rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
    contexto: { excepcionResuelta: true },
  });
  if (!check.allowed) throw new Error(check.reason || 'TRANSICION_OS_DENEGADA');
  const nowIso = new Date().toISOString();
  const osRef = erpDoc('erp_ordenes_servicio', os.id);
  const exRef = exId ? erpDoc('erp_excepciones', exId) : null;
  await runTransaction(db, async (tx) => {
    const osSnap = await tx.get(osRef);
    if (!osSnap.exists()) throw new Error('OS_NO_EXISTE');
    const liveOs = osSnap.data();
    if (liveOs.estado !== 'bloqueada_excepcion') {
      throw new Error('OS_NO_BLOQUEADA');
    }
    const exSnap = exRef ? await tx.get(exRef) : null;
    const pausadas = liveOs.bloqueadaDesdeAt ? Math.max(0, horasEntre(liveOs.bloqueadaDesdeAt, nowIso)) : 0;
    if (exSnap?.exists()) {
      tx.update(exRef, { estado: 'resuelta', aprobadoPorUid: uid, resolucion: nota, resolvedAt: nowIso, updatedAt: nowIso });
    }
    tx.update(osRef, {
      estado: liveOs.estadoPrevio,
      horasPausadasSLA: Math.round(((Number(liveOs.horasPausadasSLA) || 0) + pausadas) * 100) / 100,
      bloqueadaDesdeAt: null,
      motivoBloqueo: null,
      updatedAt: nowIso,
    });
  });
}

export async function updateOsFields(osId, patch) {
  await updateDoc(erpDoc('erp_ordenes_servicio', osId), { ...patch, updatedAt: new Date().toISOString() });
}

export async function saveEquipoOs(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    osId: payload.osId,
    consecutivoOS: payload.consecutivoOS || '',
    instrumentId: payload.instrumentId || null,
    equipo: String(payload.equipo || '').trim(),
    marca: String(payload.marca || '').trim(),
    modelo: String(payload.modelo || '').trim(),
    serial: String(payload.serial || '').trim(),
    codigoInterno: String(payload.codigoInterno || '').trim(),
    magnitud: String(payload.magnitud || '').trim(),
    estadoEquipo: payload.estadoEquipo || 'no_iniciado',
    accesorios: String(payload.accesorios || '').trim(),
    observaciones: String(payload.observaciones || '').trim(),
    ...(payload.certificadoStoragePath ? { certificadoStoragePath: payload.certificadoStoragePath } : {}),
    ...(payload.certificadoUrl ? { certificadoUrl: payload.certificadoUrl } : {}),
    ...(payload.fechaCertificado ? { fechaCertificado: payload.fechaCertificado } : {}),
    ...(payload.resultadoConformidad ? { resultadoConformidad: payload.resultadoConformidad } : {}),
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_equipos_os', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_equipos_os'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function createExcepcionErp(payload, uid) {
  const nowIso = new Date().toISOString();
  const ref = doc(erpCol('erp_excepciones'));
  await setDoc(ref, {
    osId: payload.osId,
    consecutivoOS: payload.consecutivoOS || '',
    codigo: payload.codigo || 'EX-01',
    bloqueaOS: payload.bloqueaOS !== false,
    estado: 'abierta',
    descripcion: String(payload.descripcion || '').trim(),
    reportadoPorUid: uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return ref.id;
}

export async function resolveExcepcionErp(exId, uid, resolucion = '') {
  const nowIso = new Date().toISOString();
  await updateDoc(erpDoc('erp_excepciones', exId), {
    estado: 'resuelta',
    aprobadoPorUid: uid,
    resolucion: String(resolucion || '').trim(),
    resolvedAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function saveProveedorErp(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    razonSocial: String(payload.razonSocial || '').trim(),
    nit: cleanTaxId(payload.nit || ''),
    nivelAcreditacion: payload.nivelAcreditacion || 'acreditado_onac',
    acreditacionVigenciaHasta: payload.acreditacionVigenciaHasta || null,
    condicionPagoProveedor: payload.condicionPagoProveedor || 'credito_proveedor',
    leadTimeDias: Math.max(1, Number(payload.leadTimeDias) || 5),
    activo: payload.activo !== false,
    estadoAprobacion: payload.estadoAprobacion || 'aprobado',
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_proveedores', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_proveedores'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function saveTemperaturaLab(payload, uid) {
  const nowIso = new Date().toISOString();
  const ref = doc(erpCol('erp_temperatura_lab'));
  await setDoc(ref, {
    area: String(payload.area || 'Laboratorio Principal').trim(),
    temperaturaC: Number(payload.temperaturaC) || 20,
    humedadRelativaPct: Number(payload.humedadRelativaPct) || 50,
    registradoPorUid: uid,
    createdAt: nowIso,
  });
  return ref.id;
}

export async function saveMantenimientoOs(payload, uid) {
  const nowIso = new Date().toISOString();
  const ref = doc(erpCol('erp_mantenimientos'));
  let consecutivo = '';
  await runTransaction(db, async (tx) => {
    consecutivo = await nextCounterInTx(tx, 'MANT', 'MANT', false);
    tx.set(ref, {
      consecutivoMantenimiento: consecutivo,
      osId: payload.osId,
      equipoId: payload.equipoId || null,
      hallazgos: String(payload.hallazgos || '').trim(),
      actividadesRealizadas: String(payload.actividadesRealizadas || '').trim(),
      fotosUrls: Array.isArray(payload.fotosUrls) ? payload.fotosUrls.slice(0, 8) : [],
      ejecutadoPorUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  });
  return { id: ref.id, consecutivo };
}

export async function saveInventarioLabItem(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    descripcion: String(payload.descripcion || '').trim(),
    codigo: String(payload.codigo || '').trim(),
    categoriaPropia: payload.categoriaPropia || 'vitrina',
    politicaReposicion: payload.politicaReposicion || 'kanban_minmax',
    stockActual: Math.max(0, Number(payload.stockActual) || 0),
    stockReservado: Math.max(0, Number(payload.stockReservado) || 0),
    stockEnDemo: Math.max(0, Number(payload.stockEnDemo) || 0),
    stockMinimoSeguridad: Math.max(0, Number(payload.stockMinimoSeguridad) || 0),
    stockMaximo: Math.max(0, Number(payload.stockMaximo) || 0),
    leadTimeProveedorDias: Math.max(1, Number(payload.leadTimeProveedorDias) || 7),
    costoUnitarioPromedioCOP: Math.max(0, Number(payload.costoUnitarioPromedioCOP) || 0),
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_inventario_lab', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_inventario_lab'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function createRemisionLogistica(payload, uid) {
  const nowIso = new Date().toISOString();
  const tipo = payload.tipo || 'ingreso_cliente';
  const counterTipo = tipo === 'ingreso_cliente' ? 'ING' : tipo === 'salida_cliente' ? 'ENT' : 'REM';
  const remRef = doc(erpCol('erp_remisiones_logisticas'));
  let consecutivo = '';

  await runTransaction(db, async (tx) => {
    const usaInventario =
      ['despacho_muestra_demo', 'retorno_muestra_demo', 'despacho_venta'].includes(tipo) &&
      payload.inventarioItemId &&
      Number(payload.cantidad) > 0;
    const invRef = usaInventario ? erpDoc('erp_inventario_lab', payload.inventarioItemId) : null;
    const invSnap = invRef ? await tx.get(invRef) : null;

    consecutivo = await nextCounterInTx(tx, counterTipo, counterTipo, false);
    tx.set(remRef, {
      consecutivo,
      tipo,
      osId: payload.osId || null,
      clienteId: payload.clienteId || null,
      clienteNombre: String(payload.clienteNombre || '').trim(),
      proveedorId: payload.proveedorId || null,
      items: Array.isArray(payload.items) ? payload.items : [],
      fotosSalidaUrls: Array.isArray(payload.fotosSalidaUrls) ? payload.fotosSalidaUrls : [],
      fotosRetornoUrls: Array.isArray(payload.fotosRetornoUrls) ? payload.fotosRetornoUrls : [],
      fechaEstimadaRetorno: payload.fechaEstimadaRetorno || null,
      condicionFisica: payload.condicionFisica || 'conforme',
      estadoDemo: tipo === 'despacho_muestra_demo' ? 'en_demostracion' : payload.estadoDemo || null,
      observaciones: String(payload.observaciones || '').trim(),
      registradoPorUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (usaInventario && invSnap?.exists()) {
      const qty = Number(payload.cantidad);
      const d = invSnap.data() || {};
      const stockActual = Number(d.stockActual) || 0;
      const stockReservado = Number(d.stockReservado) || 0;
      const stockEnDemo = Number(d.stockEnDemo) || 0;
      const stockDisponible = Math.max(0, stockActual - stockReservado - stockEnDemo);

      if (tipo === 'despacho_muestra_demo') {
        if (stockDisponible < qty) throw new Error('STOCK_INSUFICIENTE_PARA_DEMO');
        tx.update(invRef, { stockEnDemo: stockEnDemo + qty, updatedAt: nowIso });
      } else if (tipo === 'retorno_muestra_demo') {
        tx.update(invRef, { stockEnDemo: Math.max(0, stockEnDemo - qty), updatedAt: nowIso });
      } else if (tipo === 'despacho_venta') {
        if (stockActual < qty) throw new Error('STOCK_INSUFICIENTE_PARA_VENTA');
        tx.update(invRef, {
          stockActual: Math.max(0, stockActual - qty),
          stockReservado: Math.max(0, stockReservado - qty),
          updatedAt: nowIso,
        });
      }

      const movTipo =
        tipo === 'despacho_muestra_demo'
          ? 'salida_muestra_demo'
          : tipo === 'retorno_muestra_demo'
            ? 'retorno_muestra_demo'
            : 'salida_venta_vitrina';
      tx.set(doc(erpCol('erp_movimientos_inventario')), {
        itemId: payload.inventarioItemId,
        tipo: movTipo,
        cantidad: qty,
        costoUnitarioCOP: Number(d.costoUnitarioPromedioCOP) || 0,
        costoTotalCOP: (Number(d.costoUnitarioPromedioCOP) || 0) * qty,
        remisionId: remRef.id,
        registradoPorUid: uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  return { id: remRef.id, consecutivo };
}

export async function saveHitoProyecto(payload, existingId = null) {
  const nowIso = new Date().toISOString();
  const data = {
    osId: payload.osId,
    consecutivoOS: String(payload.consecutivoOS || '').trim(),
    clienteId: String(payload.clienteId || '').trim(),
    titulo: String(payload.titulo || '').trim(),
    porcentajeCobro: Math.max(0, Math.min(100, Number(payload.porcentajeCobro) || 0)),
    montoHitoCOP: Math.max(0, Number(payload.montoHitoCOP) || 0),
    fechaCompromiso: payload.fechaCompromiso || nowIso.slice(0, 10),
    estado: payload.estado || 'pendiente',
    evidenciaUrl: payload.evidenciaUrl || null,
    updatedAt: nowIso,
  };
  if (existingId) {
    await updateDoc(erpDoc('erp_hitos_os', existingId), data);
    return existingId;
  }
  const ref = doc(erpCol('erp_hitos_os'));
  await setDoc(ref, { ...data, createdAt: nowIso });
  return ref.id;
}

export async function updateHitoEstado(hitoId, { estado, evidenciaUrl = null }) {
  const patch = { estado, updatedAt: new Date().toISOString() };
  if (evidenciaUrl !== null) patch.evidenciaUrl = evidenciaUrl;
  await updateDoc(erpDoc('erp_hitos_os', hitoId), patch);
}

export async function getPublicOsStatusRemote(token) {
  const fn = httpsCallable(functions, 'getPublicOsStatus');
  const res = await fn({ token });
  return res.data;
}

// ---------------------------------------------------------------------------
// Hito 4 · Tesorería M7, Gastos de Campo M7.3 & Exportador Siigo M7.2
// ---------------------------------------------------------------------------

export async function registrarMovimientoCaja(payload, uid = null) {
  const nowIso = new Date().toISOString();
  const montoEsperadoCOP = Math.max(1, Math.round(Number(payload.montoEsperadoCOP) || 0));
  const montoPagadoCOP = Math.max(0, Math.min(montoEsperadoCOP, Math.round(Number(payload.montoPagadoCOP) || 0)));
  const est = calcularEstadoMovimientoCaja({
    montoEsperadoCOP,
    montoPagadoCOP,
    fechaEsperada: payload.fechaEsperada,
  });
  const ref = doc(erpCol('erp_movimientos_caja'));
  await setDoc(ref, {
    tipo: payload.tipo || 'egreso_gasto_fijo',
    osId: payload.osId || null,
    consecutivoOS: payload.consecutivoOS || '',
    clienteId: payload.clienteId || null,
    clienteNombre: String(payload.clienteNombre || '').trim(),
    concepto: String(payload.concepto || '').trim(),
    baseGravableExIvaCOP: Math.max(0, Math.round(Number(payload.baseGravableExIvaCOP) || 0)),
    ivaMovimientoCOP: Math.max(0, Math.round(Number(payload.ivaMovimientoCOP) || 0)),
    retencionesSiigoCOP: Math.max(0, Math.round(Number(payload.retencionesSiigoCOP) || 0)),
    notaCreditoBaseExIvaCOP: 0,
    montoEsperadoCOP,
    montoPagadoCOP,
    saldoPendienteCOP: est.saldoPendienteCOP,
    estado: est.estado,
    fechaEsperada: payload.fechaEsperada || nowIso.slice(0, 10),
    fechaReal: montoPagadoCOP > 0 ? nowIso.slice(0, 10) : null,
    siigoFacturaNum: String(payload.siigoFacturaNum || '').trim(),
    ...(uid ? { registradoPorUid: uid } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return ref.id;
}

export async function registrarRecaudoMovimiento(mov, abonoCOP, siigoFacturaNum = '') {
  const nowIso = new Date().toISOString();
  const abonoEntero = Math.max(0, Math.round(Number(abonoCOP) || 0));
  const movRef = erpDoc('erp_movimientos_caja', mov.id);

  await runTransaction(db, async (tx) => {
    const movSnap = await tx.get(movRef);
    if (!movSnap.exists()) {
      throw new Error('Movimiento de caja no encontrado.');
    }
    const current = movSnap.data() || {};
    const montoEsperado = Number(current.montoEsperadoCOP) || 0;
    const montoPagadoActual = Number(current.montoPagadoCOP) || 0;
    const nuevoPagado = Math.min(montoEsperado, montoPagadoActual + abonoEntero);
    const est = calcularEstadoMovimientoCaja({
      montoEsperadoCOP: montoEsperado,
      montoPagadoCOP: nuevoPagado,
      fechaEsperada: current.fechaEsperada || mov.fechaEsperada,
    });

    tx.update(movRef, {
      montoPagadoCOP: nuevoPagado,
      saldoPendienteCOP: est.saldoPendienteCOP,
      estado: est.estado,
      fechaReal: nowIso.slice(0, 10),
      ...(siigoFacturaNum ? { siigoFacturaNum: String(siigoFacturaNum).trim() } : {}),
      updatedAt: nowIso,
    });
    const tipoMov = current.tipo || mov.tipo;
    const osId = current.osId || mov.osId;
    if (tipoMov === 'ingreso_factura' && osId) {
      tx.update(erpDoc('erp_ordenes_servicio', osId), {
        estadoPago: est.saldoPendienteCOP === 0 ? 'pagado_total' : nuevoPagado > 0 ? 'parcial' : 'pendiente',
        ...(siigoFacturaNum ? { siigoFacturaNum: String(siigoFacturaNum).trim() } : {}),
        updatedAt: nowIso,
      });
    }
  });
}

export async function registrarNotaCreditoMovimiento(mov, notaCreditoBaseExIvaCOP, siigoNotaCreditoNum) {
  const baseMax = Number(mov.baseGravableExIvaCOP) || 0;
  const val = Math.max(0, Math.min(baseMax, Math.round(Number(notaCreditoBaseExIvaCOP) || 0)));
  await updateDoc(erpDoc('erp_movimientos_caja', mov.id), {
    notaCreditoBaseExIvaCOP: val,
    siigoNotaCreditoNum: String(siigoNotaCreditoNum || '').trim(),
    updatedAt: new Date().toISOString(),
  });
}

export async function createGastoCampo(payload, uid, soporteFile = null) {
  const nowIso = new Date().toISOString();
  const ref = doc(erpCol('erp_gastos_campo'));
  let soporteFotoUrl = payload.soporteFotoUrl || '';
  if (soporteFile) {
    const up = await uploadErpFile('gastos', ref.id, soporteFile);
    soporteFotoUrl = up.url;
  }
  await setDoc(ref, {
    categoria: payload.categoria || 'viaticos',
    descripcion: String(payload.descripcion || '').trim(),
    montoCOP: Math.max(1, Math.round(Number(payload.montoCOP) || 0)),
    medioPago: payload.medioPago || 'efectivo',
    tipoSoporte: payload.tipoSoporte || 'factura_electronica',
    osId: payload.osId || null,
    consecutivoOS: payload.consecutivoOS || '',
    nitProveedor: cleanTaxId(payload.nitProveedor || ''),
    fechaGasto: payload.fechaGasto || nowIso.slice(0, 10),
    soporteFotoUrl,
    estado: 'registrado',
    registradoPorUid: uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return ref.id;
}

export async function aprobarGastoCampo(gasto, uid) {
  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    const gRef = erpDoc('erp_gastos_campo', gasto.id);
    const gSnap = await tx.get(gRef);
    if (!gSnap.exists() || gSnap.data()?.estado === 'aprobado') return;
    tx.update(gRef, {
      estado: 'aprobado',
      aprobadoPorUid: uid,
      updatedAt: nowIso,
    });
    if (gasto.osId) {
      const mRef = doc(erpCol('erp_movimientos_caja'));
      tx.set(mRef, {
        tipo: 'egreso_costo_os',
        osId: gasto.osId,
        consecutivoOS: gasto.consecutivoOS || '',
        origenGastoCampoId: gasto.id,
        concepto: `Gasto campo (${gasto.categoria}): ${gasto.descripcion}`,
        baseGravableExIvaCOP: gasto.montoCOP,
        ivaMovimientoCOP: 0,
        retencionesSiigoCOP: 0,
        notaCreditoBaseExIvaCOP: 0,
        montoEsperadoCOP: gasto.montoCOP,
        montoPagadoCOP: gasto.montoCOP,
        saldoPendienteCOP: 0,
        estado: 'pagado',
        fechaEsperada: gasto.fechaGasto || nowIso.slice(0, 10),
        fechaReal: nowIso.slice(0, 10),
        registradoPorUid: uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });
}

export async function exportarLoteSiigoTx({
  tipoArchivo,
  documentosRefs = [],
  filas,
  totalCOP = 0,
  baseGravableExIvaCOP = 0,
  ivaCOP = 0,
  uid,
}) {
  if (!Array.isArray(documentosRefs) || documentosRefs.length === 0) throw new Error('SIN_DOCUMENTOS_ELEGIBLES');
  if (!Array.isArray(filas) || filas.length === 0 || filas.length > 500) {
    throw new Error('LOTE_EXCEDE_500_FILAS');
  }
  const nowIso = new Date().toISOString();
  const loteRef = doc(erpCol('erp_lotes_siigo'));

  await runTransaction(db, async (tx) => {
    for (const refItem of documentosRefs) {
      const dSnap = await tx.get(erpDoc(refItem.colName, refItem.id));
      if (!dSnap.exists()) continue;
      if (!['erp_clientes', 'erp_proveedores'].includes(refItem.colName) && dSnap.data()?.loteSiigoId) {
        throw new Error('DOCUMENTO_YA_EXPORTADO');
      }
    }

    tx.set(loteRef, {
      tipoArchivo,
      fechaCorte: nowIso.slice(0, 10),
      documentosIncluidosIds: documentosRefs.map((r) => r.id),
      cantidadFilas: filas.length,
      totalCOP: Math.max(0, Math.round(totalCOP)),
      baseGravableExIvaCOP: Math.max(0, Math.round(baseGravableExIvaCOP)),
      ivaCOP: Math.max(0, Math.round(ivaCOP)),
      exportadoPorUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    for (const refItem of documentosRefs) {
      if (['erp_clientes', 'erp_proveedores'].includes(refItem.colName)) {
        tx.update(erpDoc(refItem.colName, refItem.id), { sincronizadoSiigo: true, updatedAt: nowIso });
      } else if (refItem.colName === 'erp_gastos_campo') {
        tx.update(erpDoc('erp_gastos_campo', refItem.id), { loteSiigoId: loteRef.id, estado: 'exportado_siigo', updatedAt: nowIso });
      } else {
        tx.update(erpDoc(refItem.colName, refItem.id), { loteSiigoId: loteRef.id, updatedAt: nowIso });
      }
    }
  });

  return loteRef.id;
}
