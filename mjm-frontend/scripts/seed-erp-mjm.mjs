import { createRequire } from 'node:module';
import { DEFAULT_MARGENES_POR_LINEA } from '../src/utils/erpCore.js';

const requireFunctions = createRequire(new URL('../functions/package.json', import.meta.url));
const isDryRun = process.argv.includes('--dry-run');
const nowIso = new Date().toISOString();

export function buildSeedPayloads(isoTimestamp = new Date().toISOString()) {
  const tenantDoc = {
    nombre_empresa: 'Asesorías Integrales MJM S.A.S.',
    nit: '901.428.256-5',
    regimenTributario: 'RST',
    notaRegimenTributario: 'Pertenecemos al Régimen Simple de Tributación (RST), por tanto no procede la aplicación de retenciones en la fuente e ICA (Art. 911 ET).',
    cuentaBancaria: 'Cuenta bancaria: ahorros Bancolombia N° 67400000507',
    siigoPrefijoFactura: 'FV-3',
    siigoPrefijoCotizacion: 'C-1',
    siigoPrefijoRemision: 'F-MJM-002',
    estadoSuscripcion: 'activo_saas',
    suscripcion_activa: true,
    features: {
      erp_mjm: true,
    },
    color_institucional_principal: '#234c74',
    color_institucional_secundario: '#f7931b',
    updatedAt: isoTimestamp,
  };

  const erpParametrosDoc = {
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
    mensajeAusenciaGerente: '',
    gerenteSuplenteUid: null,
    suplenciaHastaEpochMs: null,
    margenesPorLinea: DEFAULT_MARGENES_POR_LINEA,
    margenMacroPisoRatio: 0.5,
    siigoTipoComprobanteFactura: '',
    siigoUltimoConsecutivoFactura: 1114,
    siigoCodigoImpuestoIva: '',
    siigoCentroCostoDefault: '',
    siigoVendedorIdentificacion: '',
    siigoFormasPagoMap: {
      contado: '',
      credito: '',
    },
    simuladorDefaults: {
      extensionMesesRiesgoBaja: 24,
      extensionMesesRiesgoMedia: 18,
      verificacionIntermediaFrecuenciaMeses: 6,
      costoVerificacionDefaultSiFaltaCOP: 25000,
      descuentoConsolidacionInHousePct: 15,
      tarifaLicenciaSaasMensualCOP: 290000,
      descuentoAcuerdoMjmPct: 12,
    },
    updatedAt: isoTimestamp,
  };

  return { tenantDoc, erpParametrosDoc };
}

async function run() {
  const { tenantDoc, erpParametrosDoc } = buildSeedPayloads(nowIso);

  if (isDryRun) {
    console.log('[DRY-RUN] tenants/mjm-interno:', JSON.stringify(tenantDoc, null, 2));
    console.log('[DRY-RUN] tenants/mjm-interno/erp_config/parametros:', JSON.stringify(erpParametrosDoc, null, 2));
    return;
  }

  const { initializeApp, getApps } = requireFunctions('firebase-admin/app');
  const { getFirestore } = requireFunctions('firebase-admin/firestore');

  if (!getApps().length) {
    initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'mjm-core-bd' });
  }
  const db = getFirestore();

  const tenantRef = db.collection('tenants').doc('mjm-interno');
  const tenantSnap = await tenantRef.get();
  await tenantRef.set(
    tenantSnap.exists ? tenantDoc : { ...tenantDoc, createdAt: nowIso },
    { merge: true }
  );

  const cfgRef = tenantRef.collection('erp_config').doc('parametros');
  const cfgSnap = await cfgRef.get();
  await cfgRef.set(
    cfgSnap.exists ? erpParametrosDoc : { ...erpParametrosDoc, createdAt: nowIso },
    { merge: true }
  );

  console.log('Seed completado: tenants/mjm-interno y tenants/mjm-interno/erp_config/parametros');
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed-erp-mjm.mjs')) {
  run().catch((err) => {
    console.error('Error ejecutando seed-erp-mjm:', err);
    process.exit(1);
  });
}
