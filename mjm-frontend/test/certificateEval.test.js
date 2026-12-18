import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCalibrationCertificate,
  normalizeMagnitudeEnum
} from '../src/utils/metrologyCore.js';

test('Golden Case 1: PIE DE REY_METROTEST_2026 (CD-10894) — Conforme con EMP 0.02 mm y Zona de Duda con EMP 0.015 mm', () => {
  const cert = {
    instrumento: 'Pie de Rey',
    magnitud_reportada: 'DIMENSIONAL / LONGITUD',
    unidad: 'mm',
    grupos_calibracion: [
      {
        id: 'ext',
        funcion: 'Escala de Exteriores',
        intervalo: '0 a 150 mm',
        unidad: 'mm',
        tipo_desviacion: 'error',
        puntos: [
          { nominal: '0.0', patron: 0, instrumento: 0, error_reportado: 0.0, incertidumbre: 0.0093 },
          { nominal: '50.0', patron: 50, instrumento: 49.9999, error_reportado: -0.0001, incertidumbre: 0.0094 },
          { nominal: '75.0', patron: 75, instrumento: 74.9902, error_reportado: -0.0098, incertidumbre: 0.0095 },
          { nominal: '150.0', patron: 150, instrumento: 150.0, error_reportado: 0.0, incertidumbre: 0.01 }
        ]
      }
    ]
  };

  assert.equal(normalizeMagnitudeEnum(cert.magnitud_reportada, cert.unidad), 'Longitud / Dimensional');

  const okEval = evaluateCalibrationCertificate(cert, { defaultEmp: 0.02, reglaDecision: 'guard_band' });
  assert.equal(okEval.veredicto, 'Conforme');
  assert.equal(okEval.grupos[0].worstNominal, '75.0');
  assert.equal(okEval.grupos[0].maxTotalDev, 0.0193);

  const dudaEval = evaluateCalibrationCertificate(cert, { defaultEmp: 0.015, reglaDecision: 'guard_band' });
  assert.equal(dudaEval.veredicto, 'Zona de Duda');
});

test('Golden Case 2: LP-0363-26 (Manómetro Uniweld 0-250 psi) — No Conforme con EMP 7.5 psi', () => {
  const cert = {
    instrumento: 'Medidor de presión con indicación analógica',
    magnitud_reportada: 'PRESIÓN',
    unidad: 'psi',
    grupos_calibracion: [
      {
        id: 'presion',
        funcion: 'Presión Manométrica',
        intervalo: '0 a 250 psi',
        unidad: 'psi',
        tipo_desviacion: 'error',
        puntos: [
          { nominal: '0', patron: 0, instrumento: 0, error_reportado: 0.0, incertidumbre: 1.5 },
          { nominal: '25', patron: 17.42, instrumento: 25.0, error_reportado: 7.6, incertidumbre: 1.5 },
          { nominal: '225', patron: 229.03, instrumento: 225.0, error_reportado: -4.0, incertidumbre: 1.5 }
        ]
      }
    ]
  };

  assert.equal(normalizeMagnitudeEnum(cert.magnitud_reportada, cert.unidad), 'Presión / Vacío');
  const res = evaluateCalibrationCertificate(cert, { defaultEmp: 7.5, reglaDecision: 'guard_band' });
  assert.equal(res.veredicto, 'No Conforme');
  assert.equal(res.grupos[0].worstNominal, '25');
  assert.equal(res.grupos[0].maxTotalDev, 9.1);
});

test('Golden Case 3: LH-1011-26 (Termohigrómetro HTC-2) — Invierte signo de Corrección y detecta No Conforme contra EMP 5.0 %HR', () => {
  const cert = {
    instrumento: 'Termohigrómetro digital',
    magnitud_reportada: 'HUMEDAD RELATIVA',
    unidad: '%HR',
    grupos_calibracion: [
      {
        id: 'hr',
        funcion: 'Humedad Relativa',
        intervalo: '10 a 99 %HR',
        unidad: '%HR',
        tipo_desviacion: 'correccion',
        puntos: [
          { nominal: '30', patron: 29.99, instrumento: 32, error_reportado: -2.0, incertidumbre: 1.1 },
          { nominal: '50', patron: 50.05, instrumento: 49, error_reportado: 1.0, incertidumbre: 1.1 },
          { nominal: '70', patron: 70.0, instrumento: 64, error_reportado: 6.0, incertidumbre: 1.4 }
        ]
      }
    ]
  };

  assert.equal(normalizeMagnitudeEnum(cert.magnitud_reportada, cert.unidad), 'Temperatura / Humedad');
  const res = evaluateCalibrationCertificate(cert, { defaultEmp: 5.0, reglaDecision: 'guard_band' });
  assert.equal(res.veredicto, 'No Conforme');
  // Corrección +6.0 -> Error de indicación -6.0
  assert.equal(res.grupos[0].worstError, -6.0);
  assert.equal(res.grupos[0].maxTotalDev, 7.4);
});

test('Golden Case 4: LE-0138-26 (Pinza UNI-T UT202A+) — Multi-función/multi-escala evalúa grupos independientes', () => {
  const cert = {
    instrumento: 'Pinza voltiamperimétrica',
    magnitud_reportada: 'ELÉCTRICA',
    unidad: 'V',
    grupos_calibracion: [
      {
        id: 'dcv_mv',
        funcion: 'Tensión continua',
        intervalo: '0 mV a 600 mV',
        unidad: 'mV',
        tipo_desviacion: 'error',
        puntos: [
          { nominal: '60', patron: 60, instrumento: 59.8, error_reportado: -0.2, incertidumbre: 0.12 },
          { nominal: '-540', patron: -540, instrumento: -538.5, error_reportado: 1.5, incertidumbre: 0.12 }
        ]
      },
      {
        id: 'ohm',
        funcion: 'Resistencia',
        intervalo: '0 Ω a 600 Ω',
        unidad: 'Ω',
        tipo_desviacion: 'error',
        puntos: [
          { nominal: '10.193', patron: 10.193, instrumento: 10.4, error_reportado: 0.21, incertidumbre: 0.11 }
        ]
      },
      {
        id: 'acv',
        funcion: 'Tensión alterna',
        intervalo: '0 V a 600 V',
        unidad: 'V',
        tipo_desviacion: 'error',
        puntos: [
          { nominal: '540 @ 400 Hz', patron: 540, instrumento: 541.6, error_reportado: 1.6, incertidumbre: 0.46 }
        ]
      }
    ]
  };

  assert.equal(normalizeMagnitudeEnum(cert.magnitud_reportada, cert.unidad), 'Electricidad / Electrónica');

  // Sin overrides -> Pendiente EMP (no mezcla unidades con defaultEmp)
  const pending = evaluateCalibrationCertificate(cert, { defaultEmp: 1.0 });
  assert.equal(pending.veredicto, 'Pendiente EMP');

  // Con EMP por escala
  const evaluated = evaluateCalibrationCertificate(cert, {
    empOverrides: { dcv_mv: 5.0, ohm: 1.0, acv: 10.0 },
    reglaDecision: 'guard_band'
  });
  assert.equal(evaluated.veredicto, 'Conforme');
  assert.equal(evaluated.grupos.length, 3);
});
