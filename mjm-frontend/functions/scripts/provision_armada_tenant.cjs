/**
 * Provisioning script for isolated pilot tenant `armada-piloto` (SPEC §4.9, Tarea 2.5).
 *
 * Prerequisites:
 *   1. npm --prefix functions install
 *   2. GOOGLE_APPLICATION_CREDENTIALS (or gcloud ADC) + ARMADA_SEED_PASSWORD env var
 *
 * Usage:
 *   node functions/scripts/provision_armada_tenant.cjs --dry-run
 *   ARMADA_SEED_PASSWORD="***" node functions/scripts/provision_armada_tenant.cjs
 */

const path = require('path');

const TENANT_ID = 'armada-piloto';
const DRY_RUN = process.argv.includes('--dry-run');

const TENANT_DOC = {
  nombre_empresa: 'Armada Nacional — Piloto Metrológico',
  nit: '899999003-ARMADA',
  logo_url: '/logos/armada-arc-logo.jpeg',
  color_institucional_principal: '#234c74',
  color_institucional_secundario: '#f7931b',
  suscripcion_activa: true,
  features: {
    costos_5_anios: true,
    prestamos_qr: true,
    herramientas_no_asegurables: true,
    multi_planta: true,
    bi_comando: true
  },
  plantas: [
    { id: 'planta-1', nombre: 'Planta 1 (Base Principal)', es_simulada: false },
    { id: 'planta-2', nombre: 'Planta 2 (Base Naval Simulada)', es_simulada: true },
    { id: 'planta-3', nombre: 'Planta 3 (Astillero Simulado)', es_simulada: true },
    { id: 'planta-4', nombre: 'Planta 4 (Flotilla Simulada)', es_simulada: true }
  ]
};

const SEED_USERS = [
  {
    email: 'admin.armada@mjm.local',
    nombre: 'Administrador Metrológico Armada',
    rol: 'cliente_admin',
    planta_id: 'planta-1'
  },
  {
    email: 'comandante.armada@mjm.local',
    nombre: 'Comandante de Mantenimiento (BI)',
    rol: 'comandante_bi',
    planta_id: 'planta-1'
  },
  {
    email: 'panol.armada@mjm.local',
    nombre: 'Operador de Pañol Planta 1',
    rol: 'operador_panol',
    planta_id: 'planta-1'
  }
];

function buildSeedPayload() {
  const nowIso = new Date().toISOString();
  const baseYear = new Date().getFullYear();

  const instruments = [
    {
      id: 'arm-inst-p1-001',
      tenantId: TENANT_ID,
      codigoMJM: 'ARM-TOR-001',
      nombre: 'Torquímetro Digital Naval 20-200 Nm',
      marca: 'Snap-On',
      modelo: 'ATECH3FR250B',
      serie: 'SN-ARM-1001',
      ubicacion: 'Taller Propulsión P1',
      responsable: 'Suboficial Jefe Ramírez',
      magnitud: 'Longitud / Dimensional',
      rango_medicion: '20 - 200 Nm',
      resolucion: '0.1 Nm',
      tolerancia_proceso: 2.0,
      unidad_medida: 'Nm',
      riesgo_operativo: 'Crítica',
      estado: 'Activo',
      planta_id: 'planta-1',
      es_simulado: false,
      prestamo_activo_id: null,
      valor_reposicion: 4200000,
      costo_calibracion_est: 480000,
      costo_mantenimiento_est: 210000,
      costo_verificacion_est: 120000,
      costo_calificacion_est: 0,
      rutinas: {
        calibracion: true,
        calibracion_frecuencia: 12,
        calibracion_fecha_inicial: `${baseYear}-03-15`,
        calibracion_anos: 5,
        mantenimiento: true,
        mantenimiento_frecuencia: 6,
        mantenimiento_fecha_inicial: `${baseYear}-05-10`,
        mantenimiento_anos: 5
      },
      historial: [
        {
          fecha: `${baseYear}-03-15`,
          tipo: 'Calibración',
          declaracion_conformidad: 'Conforme',
          costo_real: 460000
        }
      ],
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'arm-inst-p2-001',
      tenantId: TENANT_ID,
      codigoMJM: 'ARM-MAN-002',
      nombre: 'Manómetro Patrón Alta Presión 0-400 bar',
      marca: 'WIKA',
      modelo: 'CPG1500',
      serie: 'SN-ARM-2001',
      ubicacion: 'Banco Hidráulico P2',
      responsable: 'Técnico Torres',
      magnitud: 'Presión / Vacío',
      rango_medicion: '0 - 400 bar',
      resolucion: '0.05 bar',
      tolerancia_proceso: 0.5,
      unidad_medida: 'bar',
      riesgo_operativo: 'Alta',
      estado: 'No Conforme',
      planta_id: 'planta-2',
      es_simulado: true,
      prestamo_activo_id: null,
      valor_reposicion: 3500000,
      costo_calibracion_est: 520000,
      costo_mantenimiento_est: 260000,
      costo_verificacion_est: 110000,
      rutinas: {
        calibracion: true,
        calibracion_frecuencia: 12,
        calibracion_fecha_inicial: `${baseYear}-04-01`,
        calibracion_anos: 5
      },
      historial: [
        {
          fecha: `${baseYear}-08-20`,
          tipo: 'Mantenimiento',
          subtipo_mantenimiento: 'Correctivo',
          costo_real: 1950000,
          declaracion_conformidad: 'Conforme'
        }
      ],
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'arm-inst-p3-001',
      tenantId: TENANT_ID,
      codigoMJM: 'ARM-MUL-003',
      nombre: 'Multímetro True-RMS Grado Naval',
      marca: 'Fluke',
      modelo: '87V-MAX',
      serie: 'SN-ARM-3001',
      ubicacion: 'Laboratorio Eléctrico P3',
      responsable: 'Ing. Castro',
      magnitud: 'Electricidad / Electrónica',
      rango_medicion: '0 - 1000 V',
      resolucion: '0.01 V',
      tolerancia_proceso: 0.5,
      unidad_medida: 'V',
      riesgo_operativo: 'Alta',
      estado: 'Activo',
      planta_id: 'planta-3',
      es_simulado: true,
      prestamo_activo_id: null,
      valor_reposicion: 2900000,
      costo_calibracion_est: 390000,
      costo_mantenimiento_est: 150000,
      rutinas: {
        calibracion: true,
        calibracion_frecuencia: 12,
        calibracion_fecha_inicial: `${baseYear}-07-01`,
        calibracion_anos: 5
      },
      historial: [],
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'arm-inst-p4-001',
      tenantId: TENANT_ID,
      codigoMJM: 'ARM-TER-004',
      nombre: 'Termohigrómetro Digital Cámara Fría',
      marca: 'Testo',
      modelo: '608-H1',
      serie: 'SN-ARM-4001',
      ubicacion: 'Almacén Logístico P4',
      responsable: 'Cabo Pérez',
      magnitud: 'Temperatura / Humedad',
      rango_medicion: '0 - 50 °C',
      resolucion: '0.1 °C',
      tolerancia_proceso: 1.0,
      unidad_medida: '°C',
      riesgo_operativo: 'Media',
      estado: 'Activo',
      planta_id: 'planta-4',
      es_simulado: true,
      prestamo_activo_id: null,
      valor_reposicion: 1400000,
      costo_calibracion_est: 240000,
      costo_verificacion_est: 80000,
      rutinas: {
        calibracion: true,
        calibracion_frecuencia: 12,
        calibracion_fecha_inicial: `${baseYear}-09-10`,
        calibracion_anos: 5
      },
      historial: [],
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  const herramientas = [
    {
      id: 'arm-her-p1-001',
      codigo_barras: 'HER-ARM-001',
      nombre: 'Llave de Tubos 18 pulgadas Heavy Duty',
      marca: 'RIDGID',
      planta_duena_id: 'planta-1',
      estado: 'En Pañol',
      ubicacion_actual: 'Planta 1 (Base Principal) - Pañol',
      prestamo_activo_id: null,
      valor_reposicion: 320000,
      es_simulado: false,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'arm-her-p2-001',
      codigo_barras: 'HER-ARM-002',
      nombre: 'Juego de Copas de Impacto 1/2"',
      marca: 'Stanley',
      planta_duena_id: 'planta-2',
      estado: 'En Pañol',
      ubicacion_actual: 'Planta 2 (Base Naval Simulada) - Pañol',
      prestamo_activo_id: null,
      valor_reposicion: 450000,
      es_simulado: true,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  const funcionarios = [
    {
      id: 'arm-func-p1-001',
      nombre: 'Suboficial Jefe Carlos Ramírez',
      grado_o_cargo: 'Supervisor Mecánico',
      documento_o_codigo: 'CARNET-ARM-101',
      planta_id: 'planta-1',
      activo: true,
      es_simulado: false
    },
    {
      id: 'arm-func-p2-001',
      nombre: 'Técnico Naval Andrés Torres',
      grado_o_cargo: 'Especialista Hidráulico',
      documento_o_codigo: 'CARNET-ARM-202',
      planta_id: 'planta-2',
      activo: true,
      es_simulado: true
    }
  ];

  return { instruments, herramientas, funcionarios };
}

async function main() {
  const seed = buildSeedPayload();

  if (DRY_RUN) {
    console.log(JSON.stringify({
      mode: 'DRY_RUN',
      tenantId: TENANT_ID,
      features: TENANT_DOC.features,
      plantasCount: TENANT_DOC.plantas.length,
      usersCount: SEED_USERS.length,
      instrumentsCount: seed.instruments.length,
      herramientasCount: seed.herramientas.length,
      funcionariosCount: seed.funcionarios.length
    }, null, 2));
    return;
  }

  const seedPassword = process.env.ARMADA_SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error('Defina la variable de entorno ARMADA_SEED_PASSWORD (mínimo 8 caracteres).');
  }

  // Load firebase-admin from functions/node_modules
  const admin = require(path.resolve(__dirname, '../node_modules/firebase-admin'));
  if (admin.apps.length === 0) {
    admin.initializeApp();
  }
  const auth = admin.auth();
  const db = admin.firestore();

  // 1. Tenant Document
  await db.collection('tenants').doc(TENANT_ID).set(TENANT_DOC, { merge: true });

  // 2. Auth Users + Custom Claims + usuarios/{uid} mirror
  for (const u of SEED_USERS) {
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(u.email);
    } catch (err) {
      if (err?.code !== 'auth/user-not-found') {
        throw err;
      }
      userRecord = await auth.createUser({
        email: u.email,
        password: seedPassword,
        displayName: u.nombre,
        emailVerified: true
      });
    }

    await auth.setCustomUserClaims(userRecord.uid, {
      tenantId: TENANT_ID,
      rol: u.rol,
      isSuperAdmin: false
    });

    await db.collection('usuarios').doc(userRecord.uid).set({
      email: u.email,
      nombre: u.nombre,
      rol: u.rol,
      tenantId: TENANT_ID,
      planta_id: u.planta_id,
      isSuperAdmin: false
    }, { merge: true });
  }

  // 3. Seed collections
  const batch = db.batch();
  seed.instruments.forEach((inst) => {
    const ref = db.collection('tenants').doc(TENANT_ID).collection('inventario_metrologico').doc(inst.id);
    batch.set(ref, inst, { merge: true });
  });
  seed.herramientas.forEach((h) => {
    const ref = db.collection('tenants').doc(TENANT_ID).collection('herramientas_mano').doc(h.id);
    batch.set(ref, h, { merge: true });
  });
  seed.funcionarios.forEach((f) => {
    const ref = db.collection('tenants').doc(TENANT_ID).collection('funcionarios').doc(f.id);
    batch.set(ref, f, { merge: true });
  });
  await batch.commit();

  console.log(`Provisionamiento completo de ${TENANT_ID}: ${SEED_USERS.length} usuarios + ${seed.instruments.length} instrumentos + ${seed.herramientas.length} herramientas.`);
}

main().catch((err) => {
  console.error('Error en provision_armada_tenant.cjs:', err.message);
  process.exit(1);
});
