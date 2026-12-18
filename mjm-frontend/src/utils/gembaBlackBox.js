/**
 * @fileoverview Caja Negra del Gemba (REF-TELEMETRIA-SENTRY-FORENSE-GEMBA v1.0).
 * Motor headless puro (<3KB, 0 dependencias externas) con sanitización Zero-Leak,
 * código corto #GF-XXXX y deduplicación por huella (cooldown 60s).
 */

const SENSITIVE_KEY_REGEX = /password|pass|token|secret|apikey|authorization|cookie|base64/i;
const COOLDOWN_MS = 60 * 1000;
const recentFingerprints = new Map();

export function redactSensitiveText(str) {
  let s = String(str || '');
  s = s.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  s = s.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9._-]+\b/g, '[REDACTED_JWT]');
  s = s.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]');
  s = s.replace(/([?&](?:key|token|password|secret)=)[^&\s]+/gi, '$1[REDACTED]');
  return s;
}

export function sanitizeTelemetryPayload(input, depth = 0) {
  if (depth > 3 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    const redacted = redactSensitiveText(input);
    return redacted.length > 400 ? `${redacted.slice(0, 400)}...[TRUNCATED_${redacted.length}_CHARS]` : redacted;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 10).map((item) => sanitizeTelemetryPayload(item, depth + 1));
  }
  if (typeof input === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(input)) {
      clean[k] = SENSITIVE_KEY_REGEX.test(k) ? '[REDACTED_SECRET]' : sanitizeTelemetryPayload(v, depth + 1);
    }
    return clean;
  }
  return input;
}

export function generateShortTraceCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = 'GF-';
  for (let i = 0; i < 4; i += 1) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export function buildGembaTelemetryRecord(err, meta = {}) {
  const errorObj = err instanceof Error ? err : new Error(String(err || 'UnknownError'));
  const traceCode = generateShortTraceCode();
  const source = meta.source || 'CLIENT_BOUNDARY';
  const routeOrComponent = meta.routeOrComponent || 'unknown';
  const errorName = errorObj.name || 'Error';
  const errorMessage = redactSensitiveText(errorObj.message || 'Sin mensaje').slice(0, 500);
  const stackTopLines = errorObj.stack ? redactSensitiveText(errorObj.stack.split('\n').slice(0, 8).join('\n')).slice(0, 1400) : '';
  const fingerprint = `${source}:${routeOrComponent}:${errorName}:${errorMessage.slice(0, 80)}`;

  return {
    traceCode,
    fingerprint,
    timestampIso: new Date().toISOString(),
    severity: meta.severity || 'ERROR',
    source,
    routeOrComponent,
    tenantId: meta.tenantId || null,
    userIdOrStation: meta.userIdOrStation || null,
    rol: meta.rol || null,
    errorName,
    errorMessage,
    stackTopLines,
    sanitizedContext: meta.sanitizedContext ? sanitizeTelemetryPayload(meta.sanitizedContext) : null,
  };
}

export function shouldSendWithCooldown(fingerprint, nowMs = Date.now()) {
  const last = recentFingerprints.get(fingerprint) || 0;
  if (nowMs - last < COOLDOWN_MS) return false;
  recentFingerprints.set(fingerprint, nowMs);
  if (recentFingerprints.size > 100) {
    const oldestKey = recentFingerprints.keys().next().value;
    recentFingerprints.delete(oldestKey);
  }
  return true;
}

/**
 * Fire-and-forget no bloqueante hacia un persistFn (ej. Firestore addDoc).
 */
export function reportGembaError(err, meta = {}, persistFn = null) {
  try {
    const record = buildGembaTelemetryRecord(err, meta);
    if (!shouldSendWithCooldown(record.fingerprint)) return record.traceCode;
    if (record.userIdOrStation && typeof persistFn === 'function') {
      Promise.resolve(persistFn(record)).catch(() => {});
    }
    return record.traceCode;
  } catch (_) {
    return 'GF-0000';
  }
}
