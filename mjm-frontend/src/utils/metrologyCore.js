/**
 * METROLOGY CORE MODULE (ISO 10012 / ISO/IEC 17025)
 * Motor puro de cálculos metrológicos y proyección de actividades operativas.
 * Arquitectura Limpia: Cero dependencias de estado o librerías de UI.
 */

export const buildExpectedActivities = (tenantId, instrumentId, instrumentData) => {
  const rutinas = instrumentData.rutinas || {};
  const routineKeys = ['calibracion', 'verificacion', 'mantenimiento', 'calificacion'];
  const routineLabels = {
    calibracion: 'Calibración',
    verificacion: 'Verificación',
    mantenimiento: 'Mantenimiento',
    calificacion: 'Calificación'
  };

  const expectedActivities = [];

  for (const key of routineKeys) {
    if (rutinas[key]) {
      const freqMonths = Number(rutinas[`${key}_frecuencia`]) || 12;
      const startDateStr = rutinas[`${key}_fecha_inicial`];
      if (!startDateStr) continue;

      const [year, month, day] = startDateStr.split('-').map(Number);
      const current = new Date(year, month - 1, day);
      
      const years = Number(rutinas[`${key}_anos`]) || 5;
      const count = Math.max(1, Math.floor((years * 12) / freqMonths));

      for (let i = 0; i < count; i++) {
        const y = current.getFullYear();
        const m = String(current.getMonth() + 1).padStart(2, '0');
        const dVal = String(current.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${dVal}`;

        const isLast = (i === count - 1);

        const activityData = {
          tenantId,
          instrumentId,
          instrumentNombre: instrumentData.nombre || 'Instrumento',
          codigoMJM: instrumentData.codigoMJM || instrumentData.codigo || '',
          tipo: routineLabels[key],
          estado: 'todo',
          fechaProgramada: dateStr,
          priority: instrumentData.riesgo_operativo === 'Alta' || instrumentData.riesgo_operativo === 'Crítica' ? 'high' : 'medium',
        };

        if (instrumentData.planta_id !== undefined) {
          activityData.planta_id = instrumentData.planta_id;
        }
        if (instrumentData.es_simulado !== undefined) {
          activityData.es_simulado = instrumentData.es_simulado;
        }

        if (isLast) {
          activityData.is_last_of_5_years = true;
        }

        expectedActivities.push(activityData);

        // Safe Date increment: calculate next occurrence relative to original start date
        const nextTargetMonth = (month - 1) + ((i + 1) * freqMonths);
        const nextDate = new Date(year, nextTargetMonth, day);
        if (nextDate.getDate() !== day) {
          nextDate.setDate(0);
        }
        current.setTime(nextDate.getTime());
      }
    }
  }

  return expectedActivities;
};

/**
 * Cálculo seguro de la siguiente fecha de rutina con protección contra rollover de fin de mes.
 * Si la fecha inicial es un día 31 y el mes de destino tiene menos días (p. ej. 28, 29 o 30),
 * se ajusta automáticamente al último día válido de dicho mes.
 *
 * @param {string|Date} startDateStr - Fecha inicial (formato YYYY-MM-DD o Date)
 * @param {number} freqMonths - Periodicidad en meses (por defecto 12)
 * @returns {string|null} - Fecha proyectada en formato YYYY-MM-DD, o null si es inválida
 */
export const calculateNextRoutineDate = (startDateStr, freqMonths = 12) => {
  if (!startDateStr) return null;
  try {
    let year, month, day;
    if (typeof startDateStr === 'string') {
      const cleanStr = startDateStr.split('T')[0];
      const parts = cleanStr.split('-').map(Number);
      if (parts.length === 3 && !parts.some(isNaN)) {
        [year, month, day] = parts;
      } else {
        const d = new Date(startDateStr);
        if (isNaN(d.getTime())) return null;
        year = d.getFullYear();
        month = d.getMonth() + 1;
        day = d.getDate();
      }
    } else if (startDateStr instanceof Date) {
      if (isNaN(startDateStr.getTime())) return null;
      year = startDateStr.getFullYear();
      month = startDateStr.getMonth() + 1;
      day = startDateStr.getDate();
    } else if (typeof startDateStr === 'object' && typeof startDateStr.seconds === 'number') {
      const d = new Date(startDateStr.seconds * 1000);
      year = d.getFullYear();
      month = d.getMonth() + 1;
      day = d.getDate();
    } else {
      const d = new Date(startDateStr);
      if (isNaN(d.getTime())) return null;
      year = d.getFullYear();
      month = d.getMonth() + 1;
      day = d.getDate();
    }

    const freq = Number(freqMonths) || 12;
    const nextTargetMonth = (month - 1) + freq;
    const nextDate = new Date(year, nextTargetMonth, day);
    if (nextDate.getDate() !== day) {
      nextDate.setDate(0); // Clamp al último día del mes destino si hubo overflow
    }
    const y = nextDate.getFullYear();
    const m = String(nextDate.getMonth() + 1).padStart(2, '0');
    const dVal = String(nextDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${dVal}`;
  } catch (err) {
    return null;
  }
};

/**
 * Cálculo del error sistemático, incertidumbre combinada y conformidad metrológica (ISO 10012 / JCGM 106)
 * Error = V_leido - V_patron
 * Desviación Total = |Error| + U
 * % Consumo de Tolerancia (Simple) = (|Error| / EMP) * 100
 * % Consumo de Tolerancia (Guard Band) = ((|Error| + U) / EMP) * 100
 *
 * Reglas de Decisión:
 * - Sin Incertidumbre (U = 0):
 *     |Error| <= EMP -> Conforme
 *     |Error| > EMP  -> No Conforme
 * - Con Incertidumbre (U > 0):
 *     |Error| > EMP -> No Conforme
 *     |Error| + U > EMP -> reglaDecision === 'guard_band' ? 'Zona de Duda' : 'Conforme'
 *     de lo contrario -> Conforme
 */
export const calculateMetrologicalCheck = ({
  valorLeido,
  valorPatron,
  tolerancia,
  incertidumbre = 0,
  reglaDecision = 'guard_band'
}) => {
  const vPatron = Number(valorPatron) || 0;
  const tol = Number(tolerancia) > 0 ? Number(tolerancia) : 0.05;
  const vLeido = Number(valorLeido) || 0;
  const u = Number(incertidumbre) >= 0 ? Number(incertidumbre) : 0;

  const rawDiff = vLeido - vPatron;
  const errorVal = Number(rawDiff.toFixed(6));
  const absError = Math.abs(errorVal);
  const totalDev = Number((absError + u).toFixed(6));

  const consumoPct = tol > 0 ? Math.min(999, Math.round((absError / tol) * 100)) : 0;
  const consumoTotalPct = tol > 0 ? Math.min(999, Math.round((totalDev / tol) * 100)) : 0;

  let declaracion = 'Conforme';
  if (u > 0) {
    if (absError > tol) {
      declaracion = 'No Conforme';
    } else if (totalDev > tol) {
      declaracion = reglaDecision === 'guard_band' ? 'Zona de Duda' : 'Conforme';
    } else {
      declaracion = 'Conforme';
    }
  } else {
    declaracion = absError <= tol ? 'Conforme' : 'No Conforme';
  }

  return {
    vPatron,
    vLeido,
    errorVal,
    incertidumbre: u,
    totalDev,
    tol,
    consumoPct,
    consumoTotalPct,
    declaracion,
    isCompliant: declaracion === 'Conforme',
    isGuardBandWarning: declaracion === 'Zona de Duda'
  };
};

/**
 * Normaliza textos de magnitud o unidades de certificados ONAC a los 5 enums canónicos de SPEC.md §3.1.
 */
export const normalizeMagnitudeEnum = (rawMagnitude = '', rawUnit = '') => {
  const txt = `${rawMagnitude} ${rawUnit}`.toLowerCase();
  if (/(el[eé]ctric|tensi[oó]n|corriente|resistencia|ohmi|volt|amper|\bmv\b|\bkv\b|\bma\b|\bm?ω|\bohm|\bhz\b)/i.test(txt)) {
    return 'Electricidad / Electrónica';
  }
  if (/(presi[oó]n|vac[ií]o|\bpsi\b|\bbar\b|\bkpa\b|\bmpa\b|\bpa\b)/i.test(txt)) {
    return 'Presión / Vacío';
  }
  if (/(temperat|humedad|higro|term[oó]|\b°c\b|\b°f\b|%hr|%rh)/i.test(txt)) {
    return 'Temperatura / Humedad';
  }
  if (/(masa|pesaj|balanza|b[aá]scula|pesa|\bkg\b|\bmg\b|\bg\b)/i.test(txt)) {
    return 'Masa / Pesaje';
  }
  return 'Longitud / Dimensional';
};

const toFiniteNumber = (val) => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val === null || val === undefined || val === '') return null;
  const cleaned = String(val).replace(/,/g, '.').replace(/[±\s]/g, '');
  const match = cleaned.match(/[-+]?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
};

/**
 * Evalúa determinísticamente un certificado extraído con múltiples grupos/escalas bajo ISO 10012 / JCGM 106.
 * La IA extrae valores numéricos puros; este motor calcula errores normalizados, consumo EMP y veredictos.
 */
export const evaluateCalibrationCertificate = (extractedCert = {}, options = {}) => {
  const { empOverrides = {}, defaultEmp = null, reglaDecision = 'guard_band' } = options;
  const rawGroups = Array.isArray(extractedCert.grupos_calibracion) ? extractedCert.grupos_calibracion : [];

  const parsedDefaultEmp = toFiniteNumber(defaultEmp);
  const evaluatedGroups = rawGroups.map((group, idx) => {
    const groupId = group.id || `grupo_${idx + 1}`;
    const tipoDesviacion = group.tipo_desviacion === 'correccion' ? 'correccion' : 'error';
    const overrideEmp = toFiniteNumber(empOverrides[groupId]);
    const suggestedEmp = toFiniteNumber(group.emp_sugerido);

    // En certificados multi-escala (varios grupos con unidades distintas), defaultEmp solo aplica si hay 1 grupo o si no hay override
    const emp = (overrideEmp !== null && overrideEmp > 0)
      ? overrideEmp
      : (rawGroups.length <= 1 && parsedDefaultEmp !== null && parsedDefaultEmp > 0)
        ? parsedDefaultEmp
        : (suggestedEmp !== null && suggestedEmp > 0)
          ? suggestedEmp
          : null;

    const rawPoints = Array.isArray(group.puntos) ? group.puntos : [];
    const puntos = rawPoints.map((p) => {
      const repErr = toFiniteNumber(p.error_reportado ?? p.error);
      const patronNum = toFiniteNumber(p.patron);
      const instNum = toFiniteNumber(p.instrumento);
      // Si el lab reporta "Corrección" (Patrón - Instrumento), el error de indicación es -Corrección
      let errorVal = repErr !== null
        ? (tipoDesviacion === 'correccion' ? Number((-repErr).toFixed(6)) : Number(repErr.toFixed(6)))
        : (patronNum !== null && instNum !== null ? Number((instNum - patronNum).toFixed(6)) : 0);

      const uVal = Math.abs(toFiniteNumber(p.incertidumbre) ?? 0);

      if (emp !== null && emp > 0) {
        const check = calculateMetrologicalCheck({
          valorPatron: 0,
          valorLeido: errorVal,
          tolerancia: emp,
          incertidumbre: uVal,
          reglaDecision
        });
        return {
          ...p,
          errorVal,
          incertidumbreVal: uVal,
          totalDev: check.totalDev,
          consumoPct: check.consumoPct,
          consumoTotalPct: check.consumoTotalPct,
          declaracion: check.declaracion
        };
      }

      return {
        ...p,
        errorVal,
        incertidumbreVal: uVal,
        totalDev: Number((Math.abs(errorVal) + uVal).toFixed(6)),
        consumoPct: null,
        consumoTotalPct: null,
        declaracion: 'Pendiente EMP'
      };
    });

    let worstPoint = null;
    for (const pt of puntos) {
      if (!worstPoint || pt.totalDev > worstPoint.totalDev) {
        worstPoint = pt;
      }
    }

    let veredictoGrupo = 'Pendiente EMP';
    if (emp !== null && emp > 0 && puntos.length > 0) {
      if (puntos.some((pt) => pt.declaracion === 'No Conforme')) veredictoGrupo = 'No Conforme';
      else if (puntos.some((pt) => pt.declaracion === 'Zona de Duda')) veredictoGrupo = 'Zona de Duda';
      else veredictoGrupo = 'Conforme';
    } else if (puntos.length === 0) {
      veredictoGrupo = 'Pendiente EMP';
    }

    return {
      id: groupId,
      funcion: group.funcion || 'Medición General',
      intervalo: group.intervalo || extractedCert.rango || '',
      unidad: group.unidad || extractedCert.unidad || '',
      tipo_desviacion: tipoDesviacion,
      emp,
      emp_sugerido: suggestedEmp,
      puntos,
      worstError: worstPoint ? worstPoint.errorVal : 0,
      worstU: worstPoint ? worstPoint.incertidumbreVal : 0,
      maxTotalDev: worstPoint ? worstPoint.totalDev : 0,
      maxConsumoPct: worstPoint ? worstPoint.consumoTotalPct : null,
      worstNominal: worstPoint ? worstPoint.nominal : null,
      veredicto: veredictoGrupo
    };
  });

  // Veredicto global por prioridad de riesgo
  let veredicto = 'Pendiente EMP';
  if (evaluatedGroups.some((g) => g.veredicto === 'No Conforme')) {
    veredicto = 'No Conforme';
  } else if (evaluatedGroups.some((g) => g.veredicto === 'Zona de Duda')) {
    veredicto = 'Zona de Duda';
  } else if (evaluatedGroups.length > 0 && evaluatedGroups.every((g) => g.veredicto === 'Conforme')) {
    veredicto = 'Conforme';
  }

  // Grupo más crítico para resumen ejecutivo
  const worstGroup = evaluatedGroups.reduce((acc, g) => {
    if (!acc) return g;
    const gScore = g.veredicto === 'No Conforme' ? 3 : g.veredicto === 'Zona de Duda' ? 2 : g.veredicto === 'Conforme' ? 1 : 0;
    const aScore = acc.veredicto === 'No Conforme' ? 3 : acc.veredicto === 'Zona de Duda' ? 2 : acc.veredicto === 'Conforme' ? 1 : 0;
    if (gScore !== aScore) return gScore > aScore ? g : acc;
    return (g.maxConsumoPct ?? -1) > (acc.maxConsumoPct ?? -1) ? g : acc;
  }, null);

  const aptitud_de_uso = veredicto === 'Conforme'
    ? 'Apto para uso sin restricciones'
    : veredicto === 'Zona de Duda'
      ? 'Uso condicionado (Zona de Duda JCGM 106 — revisar banda de guardia)'
      : veredicto === 'No Conforme'
        ? 'No apto para uso — requiere ajuste, mantenimiento correctivo o baja'
        : 'Pendiente definir EMP de proceso por escala para emitir dictamen';

  const dictamen_parrafo = worstGroup
    ? `Evaluación determinista ISO 10012 / JCGM 106 para ${extractedCert.instrumento || 'el instrumento'} (${evaluatedGroups.length} ${evaluatedGroups.length === 1 ? 'grupo' : 'grupos'} evaluados). Escala crítica: ${worstGroup.funcion}${worstGroup.intervalo ? ` (${worstGroup.intervalo})` : ''}, peor desviación |E|+U = ${worstGroup.maxTotalDev} ${worstGroup.unidad} en punto ${worstGroup.worstNominal ?? 'N/A'}${worstGroup.emp ? ` frente a EMP = ±${worstGroup.emp} ${worstGroup.unidad} (${worstGroup.maxConsumoPct}% consumo)` : ' (sin EMP asignado)'}. Veredicto global: ${veredicto}.`
    : 'No se detectaron tablas de calibración evaluables en el certificado.';

  return {
    veredicto,
    aptitud_de_uso,
    dictamen_parrafo,
    grupos: evaluatedGroups,
    worstGroup,
    error_maximo: worstGroup ? String(worstGroup.worstError) : '0',
    incertidumbre: worstGroup ? String(worstGroup.worstU) : '0',
    criterio_valor: worstGroup && worstGroup.emp ? String(worstGroup.emp) : '0',
    unidad: worstGroup ? worstGroup.unidad : (extractedCert.unidad || '')
  };
};
