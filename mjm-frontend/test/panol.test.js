import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCode128 } from '../src/utils/code128.js';
import {
  normalizeBarcode,
  isLoanOverdue,
  evaluateLoanEligibility,
  canOverrideLoan,
  canWritePanol,
  canDeletePanol
} from '../src/utils/panolRules.js';

test('Code128 Encoder: genera secuencia válida, anchura exacta y rechaza no-ASCII', () => {
  const res = encodeCode128('  arm-tor-001 ');
  assert.equal(res.valid, true);
  assert.equal(res.normalized, 'ARM-TOR-001');
  // (11 chars + Start B + Checksum) * 11 + Stop(13) = 13 * 11 + 13 = 156 módulos
  assert.equal(res.totalWidth, 156);
  assert.equal(res.bars.length, 13 * 6 + 7);

  const empty = encodeCode128('   ');
  assert.equal(empty.valid, false);

  const nonAscii = encodeCode128('PAÑOL-01');
  assert.equal(nonAscii.valid, false);
});

test('Panol Rules: normalización y vencimiento derivado en UI', () => {
  assert.equal(normalizeBarcode(' her-007 '), 'HER-007');
  assert.equal(isLoanOverdue({ estado: 'activo', fecha_compromiso: '2026-12-01' }, '2026-12-09'), true);
  assert.equal(isLoanOverdue({ estado: 'en_transito', fecha_compromiso: '2026-12-01' }, '2026-12-09'), true);
  assert.equal(isLoanOverdue({ estado: 'devuelto', fecha_compromiso: '2026-12-01' }, '2026-12-09'), false);
  assert.equal(isLoanOverdue({ estado: 'activo', fecha_compromiso: '2026-12-15' }, '2026-12-09'), false);
});

test('Panol Poka-Yoke: bloqueos de doble préstamo, herramienta dañada e instrumento vencido', () => {
  const doubleLoan = evaluateLoanEligibility({
    tipo_activo: 'herramienta',
    activo: { id: 't1', estado: 'En Pañol', prestamo_activo_id: 'loan-99' },
    todayStr: '2026-12-09'
  });
  assert.equal(doubleLoan.allowed, false);
  assert.equal(doubleLoan.reason, 'DOUBLE_LOAN');
  assert.equal(doubleLoan.overrideAllowed, false);

  const damagedTool = evaluateLoanEligibility({
    tipo_activo: 'herramienta',
    activo: { id: 't2', estado: 'Dañada', prestamo_activo_id: null },
    todayStr: '2026-12-09'
  });
  assert.equal(damagedTool.allowed, false);
  assert.equal(damagedTool.reason, 'TOOL_UNAVAILABLE');
  assert.equal(damagedTool.overrideAllowed, false);

  const expiredCalInstrument = evaluateLoanEligibility({
    tipo_activo: 'instrumento',
    activo: { id: 'inst-1', estado: 'Activo', prestamo_activo_id: null },
    activities: [
      { instrumentId: 'inst-1', tipo: 'Calibración', estado: 'todo', fechaProgramada: '2026-11-30' }
    ],
    todayStr: '2026-12-09'
  });
  assert.equal(expiredCalInstrument.allowed, false);
  assert.equal(expiredCalInstrument.reason, 'METROLOGY_BLOCK');
  assert.equal(expiredCalInstrument.overrideAllowed, true);

  const nonConformingInstrument = evaluateLoanEligibility({
    tipo_activo: 'instrumento',
    activo: { id: 'inst-2', estado: 'No Conforme', prestamo_activo_id: null },
    activities: [],
    todayStr: '2026-12-09'
  });
  assert.equal(nonConformingInstrument.allowed, false);
  assert.equal(nonConformingInstrument.reason, 'METROLOGY_BLOCK');
  assert.equal(nonConformingInstrument.overrideAllowed, true);

  const aptInstrument = evaluateLoanEligibility({
    tipo_activo: 'instrumento',
    activo: { id: 'inst-3', estado: 'Activo', prestamo_activo_id: null },
    activities: [
      { instrumentId: 'inst-3', tipo: 'Calibración', estado: 'todo', fechaProgramada: '2027-01-15' }
    ],
    todayStr: '2026-12-09'
  });
  assert.equal(aptInstrument.allowed, true);
  assert.equal(aptInstrument.reason, 'OK');
});

test('Panol RBAC helpers: permisos de override, escritura y borrado', () => {
  assert.equal(canOverrideLoan({ rol: 'operador_panol' }, false), false);
  assert.equal(canOverrideLoan({ rol: 'cliente_admin' }, false), true);
  assert.equal(canOverrideLoan({ rol: 'operador' }, true), true);

  assert.equal(canWritePanol({ rol: 'operador_panol' }, false), true);
  assert.equal(canWritePanol({ rol: 'comandante_bi' }, false), false);
  assert.equal(canWritePanol({ rol: 'operador' }, false), false);

  assert.equal(canDeletePanol({ rol: 'operador_panol' }, false), false);
  assert.equal(canDeletePanol({ rol: 'cliente_admin' }, false), true);
});
