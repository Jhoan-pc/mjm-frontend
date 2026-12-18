import test from 'node:test';
import assert from 'node:assert/strict';
import { simularAseguramiento5Anios } from '../src/utils/erpSimuladorAseguramiento.js';

test('Simulador 5 años: Escenarios A, B, C y conteo valorReposicionPendienteCount', () => {
  const instruments = [
    {
      id: 'i1',
      nombre: 'Balanza',
      riesgo_operativo: 'Baja',
      costo_calibracion_est: 200000,
      rutinas: {
        calibracion: true,
        calibracion_fecha_inicial: '2026-04-10',
        calibracion_frecuencia: 12,
        calibracion_anos: 5,
        verificacion: false,
      },
      historial: [
        { subtipo_mantenimiento: 'Correctivo', costo_real: 150000, fecha: new Date().toISOString().slice(0, 10) },
        { subtipo_mantenimiento: 'Correctivo', costo_real: 150000, fecha: new Date().toISOString().slice(0, 10) },
        { subtipo_mantenimiento: 'Correctivo', costo_real: 150000, fecha: new Date().toISOString().slice(0, 10) },
      ],
      valor_reposicion: 0,
    },
  ];

  const sinPalancas = simularAseguramiento5Anios({ instruments, ipcPct: 5, palancas: {} });
  assert.equal(sinPalancas.desglose.rutinasActualesCOP, 1105126);
  assert.equal(sinPalancas.desglose.correctivosActualesCOP, 2486534);
  assert.equal(sinPalancas.escenarioActualCOP, 3591660);
  assert.equal(sinPalancas.escenarioOptimizadoCOP, sinPalancas.escenarioActualCOP);

  const conPalancas = simularAseguramiento5Anios({
    instruments,
    ipcPct: 5,
    palancas: {
      extensionIntervalosPorRiesgo: true,
      verificacionesIntermedias: true,
      consolidacionJornadasInHouse: true,
      reemplazosRCR: true,
    },
  });
  assert.equal(conPalancas.valorReposicionPendienteCount, 1);
  assert.equal(
    conPalancas.ahorro5AniosCOP,
    conPalancas.escenarioActualCOP - conPalancas.escenarioAcuerdoMjmCOP
  );
  assert.equal(conPalancas.escenarioActualCOP, 3591660);
});
