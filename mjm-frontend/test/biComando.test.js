import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compute5YearBudget,
  evaluateInstrumentRCR,
  buildPlantOfflinePackage,
  consolidateOfflinePackages
} from '../src/utils/biComandoCore.js';

test('BI Comando: Proyección presupuestal a 5 años con IPC compuesto (0% y 10%)', () => {
  const instruments = [
    {
      id: 'inst-1',
      tenantId: 'armada-piloto',
      codigoMJM: 'ARM-001',
      planta_id: 'planta-1',
      costo_calibracion_est: 100000,
      rutinas: {
        calibracion: true,
        calibracion_fecha_inicial: '2026-04-10',
        calibracion_frecuencia: 12,
        calibracion_anos: 5
      }
    }
  ];

  const base0 = compute5YearBudget({ instruments, ipcPct: 0, baseYear: 2026 });
  assert.equal(base0.years.length, 5);
  assert.equal(base0.years[0].totalCOP, 100000);
  assert.equal(base0.years[4].totalCOP, 100000);
  assert.equal(base0.grandTotalCOP, 500000);

  const ipc10 = compute5YearBudget({ instruments, ipcPct: 10, baseYear: 2026 });
  assert.equal(ipc10.years[0].totalCOP, 100000);
  assert.equal(ipc10.years[1].totalCOP, 110000);
  assert.equal(ipc10.years[2].totalCOP, 121000);
  assert.equal(ipc10.years[3].totalCOP, 133100);
  assert.equal(ipc10.years[4].totalCOP, 146410);
  assert.equal(ipc10.grandTotalCOP, 610510);
});

test('BI Comando: Semáforo RCR Reparar vs Reemplazar y casos borde sin valor de reposición', () => {
  const redByCost = evaluateInstrumentRCR(
    {
      id: 'i-red',
      codigoMJM: 'ARM-10',
      valor_reposicion: 1000000,
      historial: [
        { fecha: '2026-08-01', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 600000 }
      ]
    },
    '2026-12-09'
  );
  assert.equal(redByCost.rcrPct, 60);
  assert.equal(redByCost.semaforo, 'rojo');
  assert.equal(redByCost.suggestedReplacement, true);

  const yellow = evaluateInstrumentRCR(
    {
      id: 'i-yel',
      codigoMJM: 'ARM-11',
      valor_reposicion: 1000000,
      historial: [
        { fecha: '2026-08-01', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 400000 }
      ]
    },
    '2026-12-09'
  );
  assert.equal(yellow.rcrPct, 40);
  assert.equal(yellow.semaforo, 'amarillo');
  assert.equal(yellow.suggestedReplacement, false);

  const missingRepoRedByCal = evaluateInstrumentRCR(
    {
      id: 'i-miss',
      codigoMJM: 'ARM-12',
      valor_reposicion: 0,
      historial: [
        { fecha: '2026-10-01', tipo: 'Calibración', declaracion_conformidad: 'No Conforme' },
        { fecha: '2026-05-01', tipo: 'Calibración', declaracion_conformidad: 'No Conforme' },
        { fecha: '2025-11-01', tipo: 'Calibración', declaracion_conformidad: 'Conforme' }
      ]
    },
    '2026-12-09'
  );
  assert.equal(missingRepoRedByCal.rcrPct, null);
  assert.equal(missingRepoRedByCal.rcrDisplay, 'Sin valor de reposición');
  assert.equal(missingRepoRedByCal.semaforo, 'rojo');
  assert.equal(missingRepoRedByCal.suggestedReplacement, true);

  const redBy3CorrectivesAndOldExcluded = evaluateInstrumentRCR(
    {
      id: 'i-3corr',
      codigoMJM: 'ARM-13',
      valor_reposicion: 0,
      historial: [
        { fecha: '2025-01-10', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 900000 }, // > 12 meses: excluido
        { fecha: '2026-02-01', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 100000 },
        { fecha: '2026-05-01', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 100000 },
        { fecha: '2026-10-01', tipo: 'Mantenimiento', subtipo_mantenimiento: 'Correctivo', costo_real: 100000 }
      ]
    },
    '2026-12-09'
  );
  assert.equal(redBy3CorrectivesAndOldExcluded.correctivos12m, 3);
  assert.equal(redBy3CorrectivesAndOldExcluded.correctivesCost12m, 300000);
  assert.equal(redBy3CorrectivesAndOldExcluded.rcrDisplay, 'Sin valor de reposición');
  assert.equal(redBy3CorrectivesAndOldExcluded.semaforo, 'rojo');
  assert.equal(redBy3CorrectivesAndOldExcluded.suggestedReplacement, true);
});

test('BI Comando: Consolidación offline .mjmreport deduplica préstamos y emite advertencias', () => {
  const pkg1 = buildPlantOfflinePackage({
    tenantId: 'armada-piloto',
    plantaId: 'planta-1',
    plantaNombre: 'Planta 1',
    instruments: [{ id: 'i1', planta_id: 'planta-1' }],
    prestamos: [
      { id: 'loan-shared', planta_origen_id: 'planta-1', planta_destino_id: 'planta-2', estado: 'en_transito', fecha_salida: '2026-12-01T10:00:00Z' }
    ]
  });

  const pkg2 = buildPlantOfflinePackage({
    tenantId: 'otro-tenant',
    plantaId: 'planta-2',
    plantaNombre: 'Planta 2',
    instruments: [{ id: 'i2', planta_id: 'planta-2' }],
    prestamos: [
      { id: 'loan-shared', planta_origen_id: 'planta-1', planta_destino_id: 'planta-2', estado: 'devuelto', fecha_salida: '2026-12-01T10:00:00Z', fecha_devolucion_real: '2026-12-05T15:00:00Z' }
    ]
  });

  const result = consolidateOfflinePackages([pkg1, pkg2], 'armada-piloto');
  assert.equal(result.loadedPlants.length, 2);
  assert.equal(result.instruments.length, 2);
  assert.equal(result.prestamos.length, 1);
  assert.equal(result.prestamos[0].estado, 'devuelto');
  assert.ok(result.warnings.some((w) => w.includes('otro-tenant')));

  const pkg1Newer = buildPlantOfflinePackage({
    tenantId: 'armada-piloto',
    plantaId: 'planta-1',
    plantaNombre: 'Planta 1 Actualizada',
    instruments: [{ id: 'i1-v2', planta_id: 'planta-1' }]
  });
  const replacedResult = consolidateOfflinePackages([pkg1, pkg1Newer], 'armada-piloto');
  assert.equal(replacedResult.loadedPlants.length, 1);
  assert.equal(replacedResult.instruments[0].id, 'i1-v2');
  assert.ok(replacedResult.warnings.some((w) => w.includes('reemplazó')));
});
