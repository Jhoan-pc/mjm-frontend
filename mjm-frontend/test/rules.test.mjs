import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const PROJECT_ID = 'mjm-rules-test';

let testEnv;

test.before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'tenants', 'mjm-interno'), {
      nombre_empresa: 'MJM Interno',
      estadoSuscripcion: 'activo_saas',
      suscripcion_activa: true,
      features: { erp_mjm: true },
    });
    await setDoc(doc(db, 'tenants', 'mjm-interno', 'erp_config', 'parametros'), {
      umbralDescuentoSinGerenciaPct: 0,
      modoAusenciaGerente: false,
      gerenteSuplenteUid: null,
      suplenciaHastaEpochMs: null,
    });
    await setDoc(doc(db, 'tenants', 'cliente-suspendido'), {
      nombre_empresa: 'Cliente Suspendido',
      estadoSuscripcion: 'suspendido',
      suscripcion_activa: false,
    });
    await setDoc(doc(db, 'tenants', 'cliente-suspendido', 'inventario_metrologico', 'inst-1'), {
      nombre: 'Balanza',
    });
    await setDoc(doc(db, 'usuarios', 'gerente-1'), {
      tenantId: 'mjm-interno',
      rol: 'mjm_gerente',
      activo: true,
    });
    await setDoc(doc(db, 'usuarios', 'admin-1'), {
      tenantId: 'mjm-interno',
      rol: 'mjm_admin',
      activo: true,
    });
    await setDoc(doc(db, 'usuarios', 'asistente-1'), {
      tenantId: 'mjm-interno',
      rol: 'mjm_asistente',
      activo: true,
    });
    await setDoc(doc(db, 'usuarios', 'ext-1'), {
      tenantId: 'cliente-suspendido',
      rol: 'cliente_admin',
      activo: true,
    });
    await setDoc(doc(db, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-1'), {
      estado: '4_pendiente_liberacion',
      lineaNegocio: 'calibracion',
      requierePagoPrevioEntrega: true,
      estadoPago: 'pendiente',
    });
    await setDoc(doc(db, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-2'), {
      estado: '5_liberada',
      requierePagoPrevioEntrega: true,
      estadoPago: 'pendiente',
    });
  });
});

test.after(async () => {
  await testEnv?.cleanup();
});

test('Escenario 3: mjm_admin no puede liberar OS 4->5 ni desactivar a mjm_gerente', async () => {
  const adminDb = testEnv.authenticatedContext('admin-1', {
    tenantId: 'mjm-interno',
    rol: 'mjm_admin',
    activo: true,
  }).firestore();

  await assertFails(
    updateDoc(doc(adminDb, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-1'), {
      estado: '5_liberada',
      updatedAt: new Date().toISOString(),
    })
  );

  await assertFails(
    updateDoc(doc(adminDb, 'usuarios', 'gerente-1'), {
      activo: false,
      updatedAt: new Date().toISOString(),
    })
  );
});

test('Escenario 4: Entrega contra pago bloqueada para asistente si estadoPago != pagado_total', async () => {
  const asisDb = testEnv.authenticatedContext('asistente-1', {
    tenantId: 'mjm-interno',
    rol: 'mjm_asistente',
    activo: true,
  }).firestore();

  await assertFails(
    updateDoc(doc(asisDb, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-2'), {
      estado: '6_entregada_cerrada',
      updatedAt: new Date().toISOString(),
    })
  );
});

test('Escenario 6 & 7: Aislamiento de tenant interno y bloqueo de tenant suspendido', async () => {
  const extDb = testEnv.authenticatedContext('ext-1', {
    tenantId: 'cliente-suspendido',
    rol: 'cliente_admin',
    activo: true,
  }).firestore();

  await assertFails(
    getDoc(doc(extDb, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-1'))
  );
  await assertFails(
    getDoc(doc(extDb, 'tenants', 'cliente-suspendido', 'inventario_metrologico', 'inst-1'))
  );

  const gerenteDb = testEnv.authenticatedContext('gerente-1', {
    tenantId: 'mjm-interno',
    rol: 'mjm_gerente',
    activo: true,
  }).firestore();

  await assertSucceeds(
    getDoc(doc(gerenteDb, 'tenants', 'mjm-interno', 'erp_ordenes_servicio', 'os-1'))
  );
});
