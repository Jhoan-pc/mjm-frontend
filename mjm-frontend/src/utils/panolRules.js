/**
 * Pure Poka-Yoke & RBAC rules for Pañol de Herramientas & Préstamos (SPEC §4.7 & §4.9).
 */

export const NON_LOANABLE_TOOL_STATES = [
  'Dañada',
  'De Baja',
  'Prestada a Técnico',
  'Prestada a Otra Planta'
];

export const NON_APT_INSTRUMENT_STATES = [
  'Vencido',
  'No Conforme',
  'Fuera de Servicio',
  'De Baja'
];

export const normalizeBarcode = (raw) => String(raw || '').trim().toUpperCase();

export const isLoanOverdue = (loan, todayStr) => {
  if (!loan || loan.estado === 'devuelto' || !loan.fecha_compromiso || !todayStr) {
    return false;
  }
  return String(loan.fecha_compromiso) < String(todayStr);
};

export const canOverrideLoan = (user, isSuperAdmin) =>
  Boolean(isSuperAdmin || user?.rol === 'cliente_admin');

export const canWritePanol = (user, isSuperAdmin) =>
  Boolean(isSuperAdmin || user?.rol === 'cliente_admin' || user?.rol === 'operador_panol');

export const canDeletePanol = (user, isSuperAdmin) =>
  Boolean(isSuperAdmin || user?.rol === 'cliente_admin');

/**
 * Evaluates whether an instrument or hand tool is eligible for loan.
 * @returns {{ allowed: boolean, reason: string, message: string, overrideAllowed: boolean }}
 */
export const evaluateLoanEligibility = ({ tipo_activo, activo, activities = [], todayStr }) => {
  if (!activo) {
    return {
      allowed: false,
      reason: 'NOT_FOUND',
      message: 'Activo no encontrado en el inventario del tenant.',
      overrideAllowed: false
    };
  }

  if (activo.prestamo_activo_id) {
    return {
      allowed: false,
      reason: 'DOUBLE_LOAN',
      message: 'Bloqueo Poka-Yoke: este activo ya tiene un préstamo abierto. Debe devolverse antes de volver a prestarlo.',
      overrideAllowed: false
    };
  }

  if (tipo_activo === 'herramienta') {
    if (NON_LOANABLE_TOOL_STATES.includes(activo.estado)) {
      return {
        allowed: false,
        reason: 'TOOL_UNAVAILABLE',
        message: `Herramienta no disponible para préstamo (estado actual: ${activo.estado}).`,
        overrideAllowed: false
      };
    }
    return {
      allowed: true,
      reason: 'OK',
      message: 'Herramienta apta en pañol para despacho.',
      overrideAllowed: false
    };
  }

  // Instrumento metrológico
  const reasons = [];
  if (NON_APT_INSTRUMENT_STATES.includes(activo.estado)) {
    reasons.push(`Estado del instrumento: ${activo.estado}`);
  }

  const refDate = todayStr || new Date().toISOString().split('T')[0];
  const expiredCalibration = (activities || []).find(
    (act) =>
      act.instrumentId === activo.id &&
      act.tipo === 'Calibración' &&
      act.estado === 'todo' &&
      act.fechaProgramada &&
      act.fechaProgramada < refDate
  );
  if (expiredCalibration) {
    reasons.push(`Calibración vencida desde ${expiredCalibration.fechaProgramada}`);
  }

  if (reasons.length > 0) {
    return {
      allowed: false,
      reason: 'METROLOGY_BLOCK',
      message: `Bloqueo Metrológico Duro: ${reasons.join(' · ')}. Requiere autorización escrita de supervisor.`,
      overrideAllowed: true
    };
  }

  return {
    allowed: true,
    reason: 'OK',
    message: 'Instrumento metrológicamente apto para préstamo.',
    overrideAllowed: false
  };
};
