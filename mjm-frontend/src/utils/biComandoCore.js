import { buildExpectedActivities } from './metrologyCore.js';

const ROUTINE_COST_FIELD = {
  'Calibración': 'costo_calibracion_est',
  'Mantenimiento': 'costo_mantenimiento_est',
  'Verificación': 'costo_verificacion_est',
  'Calificación': 'costo_calificacion_est'
};

export const formatCOP = (value) => {
  const num = Math.round(Number(value) || 0);
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(num);
};

/**
 * Computes 5-year (t=0..4) COP budget dynamically from instruments + buildExpectedActivities
 * applying compound annual IPC: Costo_t = Costo_base * (1 + IPC/100)^t.
 */
export const compute5YearBudget = ({
  instruments = [],
  ipcPct = 0,
  baseYear = new Date().getFullYear(),
  plantaFilter = 'all'
}) => {
  const safeIpc = Number.isFinite(Number(ipcPct)) ? Math.min(15, Math.max(0, Number(ipcPct))) : 0;
  const years = Array.from({ length: 5 }, (_, t) => ({
    t,
    year: baseYear + t,
    baseCOP: 0,
    totalCOP: 0,
    byType: {
      'Calibración': 0,
      'Mantenimiento': 0,
      'Verificación': 0,
      'Calificación': 0
    },
    byMonth: Array(12).fill(0),
    byPlant: {}
  }));

  const filteredInstruments =
    plantaFilter && plantaFilter !== 'all'
      ? instruments.filter((inst) => (inst.planta_id || 'planta-1') === plantaFilter)
      : instruments;

  for (const inst of filteredInstruments) {
    const acts = buildExpectedActivities(inst.tenantId || 'armada-piloto', inst.id || inst.codigoMJM, inst);
    const plantaId = inst.planta_id || 'planta-1';

    for (const act of acts) {
      if (!act.fechaProgramada) continue;
      const [yStr, mStr] = String(act.fechaProgramada).split('-');
      const actYear = Number(yStr);
      const monthIdx = Number(mStr) - 1;
      const t = actYear - baseYear;
      if (t < 0 || t > 4 || monthIdx < 0 || monthIdx > 11) continue;

      const costField = ROUTINE_COST_FIELD[act.tipo];
      const rawUnit = costField ? Number(inst[costField]) : 0;
      const baseUnit = Number.isFinite(rawUnit) && rawUnit > 0 ? Math.round(rawUnit) : 0;
      const indexedUnit = Math.round(baseUnit * Math.pow(1 + safeIpc / 100, t));

      const bucket = years[t];
      bucket.baseCOP += baseUnit;
      bucket.totalCOP += indexedUnit;
      bucket.byType[act.tipo] = (bucket.byType[act.tipo] || 0) + indexedUnit;
      bucket.byMonth[monthIdx] += indexedUnit;
      bucket.byPlant[plantaId] = (bucket.byPlant[plantaId] || 0) + indexedUnit;
    }
  }

  const grandTotalCOP = years.reduce((acc, y) => acc + y.totalCOP, 0);
  const grandBaseCOP = years.reduce((acc, y) => acc + y.baseCOP, 0);

  return {
    baseYear,
    ipcPct: safeIpc,
    years,
    grandTotalCOP,
    grandBaseCOP
  };
};

/**
 * Evaluates Repair vs Replace (RCR) index and independent red triggers (SPEC §4.8).
 */
export const evaluateInstrumentRCR = (instrument, todayStr = new Date().toISOString().split('T')[0]) => {
  const historial = Array.isArray(instrument?.historial) ? instrument.historial : [];

  const refDate = new Date(`${todayStr}T00:00:00Z`);
  const cutoffDate = new Date(refDate);
  cutoffDate.setUTCFullYear(cutoffDate.getUTCFullYear() - 1);
  const cutoffIso = cutoffDate.toISOString().split('T')[0];

  let correctivesCost12m = 0;
  let correctivos12m = 0;

  for (const entry of historial) {
    const tipoLower = String(entry?.tipo || '').toLowerCase();
    const isCorrective =
      entry?.subtipo_mantenimiento === 'Correctivo' ||
      (tipoLower.includes('mantenimiento') && tipoLower.includes('correctiv'));

    if (!isCorrective) continue;

    const fecha = String(entry?.fecha || '').split('T')[0];
    if (fecha && fecha >= cutoffIso && fecha <= todayStr) {
      correctivos12m += 1;
      const c = Number(entry?.costo_real);
      if (Number.isFinite(c) && c >= 0) {
        correctivesCost12m += Math.round(c);
      }
    }
  }

  const calibrations = historial
    .filter((entry) => String(entry?.tipo || '').toLowerCase().includes('calibraci'))
    .slice()
    .sort((a, b) => String(b?.fecha || '').localeCompare(String(a?.fecha || '')));

  const dosCalibracionesNoConformes =
    calibrations.length >= 2 &&
    calibrations[0]?.declaracion_conformidad === 'No Conforme' &&
    calibrations[1]?.declaracion_conformidad === 'No Conforme';

  const valorReposicion = Number(instrument?.valor_reposicion);
  const hasReplacementValue = Number.isFinite(valorReposicion) && valorReposicion > 0;

  const rcrPct = hasReplacementValue
    ? Number(((correctivesCost12m / valorReposicion) * 100).toFixed(1))
    : null;

  const rcrDisplay = hasReplacementValue ? `${rcrPct}%` : 'Sin valor de reposición';

  const triggerReasons = [];
  if (rcrPct !== null && rcrPct > 50) {
    triggerReasons.push(`RCR ${rcrPct}% (> 50%)`);
  }
  if (correctivos12m >= 3) {
    triggerReasons.push(`${correctivos12m} correctivos en 12 meses`);
  }
  if (dosCalibracionesNoConformes) {
    triggerReasons.push('2 calibraciones No Conformes consecutivas');
  }

  const suggestedReplacement = triggerReasons.length > 0;

  let semaforo = 'sin_dato';
  if (suggestedReplacement) {
    semaforo = 'rojo';
  } else if (rcrPct !== null) {
    semaforo = rcrPct >= 35 ? 'amarillo' : 'verde';
  }

  return {
    instrumentId: instrument?.id,
    codigoMJM: instrument?.codigoMJM || instrument?.codigo || '',
    nombre: instrument?.nombre || 'Instrumento',
    planta_id: instrument?.planta_id || 'planta-1',
    valorReposicion: hasReplacementValue ? Math.round(valorReposicion) : null,
    correctivesCost12m,
    correctivos12m,
    dosCalibracionesNoConformes,
    rcrPct,
    rcrDisplay,
    suggestedReplacement,
    semaforo,
    triggerReasons
  };
};

/**
 * Builds strict schemaVersion '1.0' offline plant package (.mjmreport).
 */
export const buildPlantOfflinePackage = ({
  tenantId,
  plantaId,
  plantaNombre,
  instruments = [],
  activities = [],
  herramientas = [],
  prestamos = [],
  funcionarios = []
}) => {
  const plantInstruments = instruments.filter((i) => (i.planta_id || 'planta-1') === plantaId);
  const instrumentPlantaMap = {};
  instruments.forEach((i) => {
    if (i.id) instrumentPlantaMap[i.id] = i.planta_id || 'planta-1';
  });

  const plantActivities = activities.filter(
    (a) => a.planta_id === plantaId || instrumentPlantaMap[a.instrumentId] === plantaId
  );
  const plantTools = herramientas.filter((h) => (h.planta_duena_id || 'planta-1') === plantaId);
  const plantOfficers = funcionarios.filter((f) => (f.planta_id || 'planta-1') === plantaId);
  const plantLoans = prestamos.filter(
    (p) => p.planta_origen_id === plantaId || p.planta_destino_id === plantaId
  );

  return {
    schemaVersion: '1.0',
    tenantId,
    plantaId,
    plantaNombre,
    exportedAt: new Date().toISOString(),
    instrumentos: plantInstruments,
    activities: plantActivities,
    herramientas_mano: plantTools,
    prestamos: plantLoans,
    funcionarios: plantOfficers
  };
};

/**
 * Consolidates up to 4 .mjmreport packages strictly in local browser memory.
 */
export const consolidateOfflinePackages = (packages = [], activeTenantId) => {
  const warnings = [];
  const byPlant = new Map();

  for (const pkg of packages) {
    if (
      !pkg ||
      pkg.schemaVersion !== '1.0' ||
      !pkg.plantaId ||
      !Array.isArray(pkg.instrumentos) ||
      !Array.isArray(pkg.activities) ||
      !Array.isArray(pkg.herramientas_mano) ||
      !Array.isArray(pkg.prestamos) ||
      !Array.isArray(pkg.funcionarios)
    ) {
      throw new Error('Archivo .mjmreport inválido: esquema 1.0 incompleto.');
    }

    if (activeTenantId && pkg.tenantId && pkg.tenantId !== activeTenantId) {
      warnings.push(
        `El reporte de ${pkg.plantaNombre || pkg.plantaId} pertenece al tenant "${pkg.tenantId}" (distinto a "${activeTenantId}").`
      );
    }

    if (byPlant.has(pkg.plantaId)) {
      warnings.push(`Se reemplazó el reporte previo de ${pkg.plantaNombre || pkg.plantaId}.`);
    }
    byPlant.set(pkg.plantaId, pkg);
  }

  const instMap = new Map();
  const actMap = new Map();
  const toolMap = new Map();
  const officerMap = new Map();
  const loanMap = new Map();
  const loadedPlants = [];

  for (const pkg of byPlant.values()) {
    loadedPlants.push({
      plantaId: pkg.plantaId,
      plantaNombre: pkg.plantaNombre || pkg.plantaId,
      exportedAt: pkg.exportedAt
    });

    pkg.instrumentos.forEach((i, idx) => instMap.set(i.id || `${pkg.plantaId}-inst-${idx}`, i));
    pkg.activities.forEach((a, idx) => actMap.set(a.id || `${pkg.plantaId}-act-${idx}`, a));
    pkg.herramientas_mano.forEach((h, idx) => toolMap.set(h.id || `${pkg.plantaId}-tool-${idx}`, h));
    pkg.funcionarios.forEach((f, idx) => officerMap.set(f.id || `${pkg.plantaId}-off-${idx}`, f));

    pkg.prestamos.forEach((p, idx) => {
      const key = p.id || `${pkg.plantaId}-loan-${idx}`;
      const prev = loanMap.get(key);
      if (!prev) {
        loanMap.set(key, p);
      } else {
        const prevTs = String(prev.fecha_devolucion_real || prev.fecha_salida || '');
        const nextTs = String(p.fecha_devolucion_real || p.fecha_salida || '');
        if (nextTs >= prevTs) {
          loanMap.set(key, p);
        }
      }
    });
  }

  return {
    loadedPlants,
    warnings,
    instruments: Array.from(instMap.values()),
    activities: Array.from(actMap.values()),
    herramientas: Array.from(toolMap.values()),
    prestamos: Array.from(loanMap.values()),
    funcionarios: Array.from(officerMap.values())
  };
};

export const exportBudgetToCSV = (budgetResult, scopeLabel = 'Todas las Plantas') => {
  const headers = ['Sede', 'Año', 'IPC (%)', 'Calibración (COP)', 'Mantenimiento (COP)', 'Verificación (COP)', 'Calificación (COP)', 'Total Año (COP)'];
  const rows = (budgetResult?.years || []).map((y) => [
    `"${scopeLabel}"`,
    y.year,
    budgetResult.ipcPct,
    y.byType['Calibración'] || 0,
    y.byType['Mantenimiento'] || 0,
    y.byType['Verificación'] || 0,
    y.byType['Calificación'] || 0,
    y.totalCOP
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
};
