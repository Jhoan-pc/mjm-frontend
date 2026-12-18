import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { calculateNextRoutineDate as esmCalc } from '../src/utils/metrologyCore.js';

const require = createRequire(import.meta.url);
const { calculateNextRoutineDate: cjsCalc } = require('../functions/dateUtils.js');

test('Paridad dateUtils (CommonJS) vs metrologyCore (ESM) en 12 casos', () => {
  const cases = [
    ['2026-01-31', 1],
    ['2024-01-31', 1],
    ['2026-03-31', 1],
    ['2026-11-30', 3],
    ['2026-05-15', 6],
    ['2026-02-28', 12],
    ['2024-02-29', 12],
    ['2024-02-29', 24],
    ['2026-12-31T15:00:00Z', 3],
    ['', 12],
    [null, 12],
    ['fecha-invalida', 6],
  ];

  for (const [start, freq] of cases) {
    assert.equal(cjsCalc(start, freq), esmCalc(start, freq), `Paridad falló para ${String(start)} + ${freq}`);
  }
});
