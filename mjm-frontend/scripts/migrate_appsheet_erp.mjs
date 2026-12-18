/**
 * Script de migración desde exportaciones AppSheet hacia `tenants/mjm-interno/*`.
 * Modo seguro: ejecuta `--dry-run` por defecto. Requiere `--apply` explícito para escribir en Firestore.
 */
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cleanTaxId, normalizeWhatsappE164 } from '../src/utils/erpCore.js';

const require = createRequire(import.meta.url);
const isApply = process.argv.includes('--apply');
const inputArg = process.argv.find((a) => a.startsWith('--input='));
const inputPath = inputArg ? inputArg.slice('--input='.length) : null;

export function normalizeAppSheetRecords(raw = {}) {
  const seenNits = new Set();
  const clientes = [];
  for (let idx = 0; idx < (Array.isArray(raw.clientes) ? raw.clientes.length : 0); idx += 1) {
    const c = raw.clientes[idx];
    const nit = cleanTaxId(c.nit || '');
    if (nit && seenNits.has(nit)) continue;
    if (nit) seenNits.add(nit);
    const wa = c.whatsapp ? normalizeWhatsappE164(c.whatsapp) : { valid: true, e164: '' };
    clientes.push({
      id: c.id || `appsheet_cli_${idx + 1}`,
      razonSocial: String(c.razonSocial || c.empresa || '').trim(),
      nit,
      contactoPrincipal: String(c.contacto || '').trim(),
      email: String(c.email || '').trim().toLowerCase(),
      whatsappE164: wa.valid ? wa.e164 : '',
      perfilFiscalCompleto: Boolean(nit && c.direccionFacturacion && c.correoFacturacion),
      origenMigracion: 'appsheet',
    });
  }

  let maxOsNum = 0;
  const ordenes = (Array.isArray(raw.ordenes) ? raw.ordenes : []).map((o, idx) => {
    const cons = String(o.consecutivoOS || `OS-${String(idx + 1).padStart(4, '0')}`).trim();
    const numMatch = cons.match(/(\d+)$/);
    if (numMatch) maxOsNum = Math.max(maxOsNum, Number(numMatch[1]) || 0);
    return {
      id: o.id || `appsheet_os_${idx + 1}`,
      consecutivoOS: cons,
      clienteNombre: String(o.clienteNombre || '').trim(),
      lineaNegocio: o.lineaNegocio || 'calibracion',
      estado: o.estado || '1_apertura',
      totalOSCOP: Math.max(0, Number(o.totalOSCOP) || 0),
      loteSiigoId: 'MIGRADO_APPSHEET',
      origenMigracion: 'appsheet',
    };
  });

  const equipos = (Array.isArray(raw.equipos) ? raw.equipos : []).map((e, idx) => ({
    id: e.id || `appsheet_eq_${idx + 1}`,
    osId: e.osId || '',
    equipo: String(e.equipo || '').trim(),
    serial: String(e.serial || '').trim(),
    estadoEquipo: e.estadoEquipo || 'no_iniciado',
    origenMigracion: 'appsheet',
  }));

  const mantenimientos = (Array.isArray(raw.mantenimientos) ? raw.mantenimientos : []).map((m, idx) => ({
    id: m.id || `appsheet_mant_${idx + 1}`,
    osId: m.osId || '',
    hallazgos: String(m.hallazgos || '').trim(),
    actividadesRealizadas: String(m.actividadesRealizadas || '').trim(),
    origenMigracion: 'appsheet',
  }));

  const inventario = (Array.isArray(raw.inventario) ? raw.inventario : []).map((i, idx) => ({
    id: i.id || `appsheet_inv_${idx + 1}`,
    descripcion: String(i.descripcion || i.nombre || '').trim(),
    codigo: String(i.codigo || '').trim(),
    stockActual: Math.max(0, Number(i.stockActual) || 0),
    stockReservado: 0,
    stockEnDemo: 0,
    origenMigracion: 'appsheet',
  }));

  const temperatura = (Array.isArray(raw.temperatura) ? raw.temperatura : []).map((t, idx) => ({
    id: t.id || `appsheet_temp_${idx + 1}`,
    area: String(t.area || 'Laboratorio Principal').trim(),
    temperaturaC: Number(t.temperaturaC) || 20,
    humedadRelativaPct: Number(t.humedadRelativaPct ?? t.humedadPct) || 50,
    origenMigracion: 'appsheet',
  }));

  return { clientes, ordenes, equipos, mantenimientos, inventario, temperatura, maxOsNum };
}

async function main() {
  let raw = {};
  if (inputPath) {
    if (!existsSync(inputPath)) throw new Error(`Archivo no encontrado: ${inputPath}`);
    raw = JSON.parse(readFileSync(inputPath, 'utf8'));
  }

  const norm = normalizeAppSheetRecords(raw);
  console.log(`[migrate_appsheet_erp] Modo: ${isApply ? 'APPLY' : 'DRY-RUN'}`);
  console.log(
    `Clientes=${norm.clientes.length}, OS=${norm.ordenes.length}, Equipos=${norm.equipos.length}, Mant=${norm.mantenimientos.length}, Inv=${norm.inventario.length}, Temp=${norm.temperatura.length}, maxOS=${norm.maxOsNum}`
  );

  if (!isApply) return;

  const { initializeApp, getApps } = require('../functions/node_modules/firebase-admin/app');
  const { getFirestore } = require('../functions/node_modules/firebase-admin/firestore');
  if (!getApps().length) initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'mjm-core-bd' });
  const db = getFirestore();
  const base = db.collection('tenants').doc('mjm-interno');
  const nowIso = new Date().toISOString();

  const writeList = async (colName, items) => {
    for (const item of items) {
      await base.collection(colName).doc(item.id).set({ ...item, updatedAt: nowIso }, { merge: true });
    }
  };

  await writeList('erp_clientes', norm.clientes);
  await writeList('erp_ordenes_servicio', norm.ordenes);
  await writeList('erp_equipos_os', norm.equipos);
  await writeList('erp_mantenimientos', norm.mantenimientos);
  await writeList('erp_inventario_lab', norm.inventario);
  await writeList('erp_temperatura_lab', norm.temperatura);

  if (norm.maxOsNum > 0) {
    const cntRef = base.collection('erp_counters').doc('OS');
    const cntSnap = await cntRef.get();
    const curVal = Number(cntSnap.data()?.valor) || 0;
    if (norm.maxOsNum > curVal) {
      await cntRef.set({ prefijo: 'OS', valor: norm.maxOsNum, updatedAt: nowIso }, { merge: true });
    }
  }
  console.log('Migración AppSheet completada.');
}

if (process.argv[1]?.endsWith('migrate_appsheet_erp.mjs')) {
  main().catch((err) => {
    console.error('Error en migrate_appsheet_erp:', err.message);
    process.exit(1);
  });
}
