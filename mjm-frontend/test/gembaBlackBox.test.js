import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGembaTelemetryRecord,
  sanitizeTelemetryPayload,
  shouldSendWithCooldown,
} from '../src/utils/gembaBlackBox.js';

test('GembaBlackBox: sanitiza secretos/base64, genera #GF-XXXX y deduplica en 60s', () => {
  const clean = sanitizeTelemetryPayload({
    password: '123',
    tokenPublico: 'abc',
    archivoBase64: 'x'.repeat(500),
    nota: 'ok',
  });
  assert.equal(clean.password, '[REDACTED_SECRET]');
  assert.equal(clean.tokenPublico, '[REDACTED_SECRET]');
  assert.equal(clean.archivoBase64, '[REDACTED_SECRET]');
  assert.equal(clean.nota, 'ok');

  const rec = buildGembaTelemetryRecord(new Error('Fallo de red'), {
    source: 'CLIENT_BOUNDARY',
    routeOrComponent: '/dashboard/erp/ordenes',
    tenantId: 'mjm-interno',
    userIdOrStation: 'u1',
  });
  assert.match(rec.traceCode, /^GF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.equal(shouldSendWithCooldown(rec.fingerprint, 100000), true);
  assert.equal(shouldSendWithCooldown(rec.fingerprint, 120000), false);
  assert.equal(shouldSendWithCooldown(rec.fingerprint, 165000), true);
});
