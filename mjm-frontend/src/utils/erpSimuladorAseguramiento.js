/**
 * @fileoverview Simulador Comercial Multi-Escenario a 5 años (M9.2).
 * Clean Boundary Harness: importa compute5YearBudget y evaluateInstrumentRCR
 * de biComandoCore.js (READ-ONLY LOCK) sin modificarlos.
 */
import { compute5YearBudget, evaluateInstrumentRCR } from './biComandoCore.js';
import { DEFAULT_ERP_PARAMETROS } from './erpCore.js';

export function simularAseguramiento5Anios({
  instruments = [],
  ipcPct = 5,
  palancas = {},
  simuladorDefaults = DEFAULT_ERP_PARAMETROS.simuladorDefaults,
} = {}) {
  const list = Array.isArray(instruments) ? instruments : [];
  const cfg = { ...DEFAULT_ERP_PARAMETROS.simuladorDefaults, ...(simuladorDefaults || {}) };
  const rate = Number(ipcPct) || 0;

  let factorIpc5 = 0;
  for (let t = 0; t < 5; t += 1) {
    factorIpc5 += (1 + rate / 100) ** t;
  }

  // Escenario A: Actual
  const rutinasActualesCOP = compute5YearBudget({ instruments: list, ipcPct: rate }).grandTotalCOP;
  let correctivosActualesCOP = 0;
  for (const inst of list) {
    const rcr = evaluateInstrumentRCR(inst);
    correctivosActualesCOP += Math.round((Number(rcr.correctivesCost12m) || 0) * factorIpc5);
  }
  const escenarioActualCOP = rutinasActualesCOP + correctivosActualesCOP;

  // Escenario B: Optimizado
  const clonB = structuredClone(list);
  let costosVerificacionIntermediaCOP = 0;
  let correctivosOptTotalCOP = 0;
  let costoReposicionRcrCOP = 0;
  let valorReposicionPendienteCount = 0;

  for (const inst of clonB) {
    const origRcr = evaluateInstrumentRCR(inst);
    let huboExtension = false;

    if (palancas.extensionIntervalosPorRiesgo) {
      const ext =
        inst.riesgo_operativo === 'Baja'
          ? cfg.extensionMesesRiesgoBaja
          : inst.riesgo_operativo === 'Media'
            ? cfg.extensionMesesRiesgoMedia
            : 0;
      if (ext > 0 && inst.rutinas) {
        huboExtension = true;
        if (inst.rutinas.calibracion) {
          inst.rutinas.calibracion_frecuencia = (Number(inst.rutinas.calibracion_frecuencia) || 12) + ext;
        }
        if (inst.rutinas.verificacion) {
          inst.rutinas.verificacion_frecuencia = (Number(inst.rutinas.verificacion_frecuencia) || 12) + ext;
        }
        if (inst.rutinas.mantenimiento) {
          inst.rutinas.mantenimiento_frecuencia = (Number(inst.rutinas.mantenimiento_frecuencia) || 12) + ext;
        }
        if (inst.rutinas.calificacion) {
          inst.rutinas.calificacion_frecuencia = (Number(inst.rutinas.calificacion_frecuencia) || 12) + ext;
        }
      }
    }

    if (palancas.verificacionesIntermedias && huboExtension && inst.rutinas?.verificacion !== true) {
      const freqM = Math.max(1, Number(cfg.verificacionIntermediaFrecuenciaMeses) || 6);
      const baseCost = Number(inst.costo_verificacion_est ?? cfg.costoVerificacionDefaultSiFaltaCOP) || 0;
      for (let m = 6; m <= 60; m += freqM) {
        const yearIdx = Math.floor((m - 1) / 12);
        costosVerificacionIntermediaCOP += Math.round(baseCost * (1 + rate / 100) ** yearIdx);
      }
    }

    if (palancas.consolidacionJornadasInHouse) {
      const desc = Number(cfg.descuentoConsolidacionInHousePct) || 0;
      inst.costo_calibracion_est = Math.round((Number(inst.costo_calibracion_est) || 0) * (1 - desc / 100));
    }

    if (palancas.reemplazosRCR && origRcr.suggestedReplacement === true) {
      if (Number(inst.valor_reposicion) > 0) {
        costoReposicionRcrCOP += Math.round(Number(inst.valor_reposicion));
      } else {
        valorReposicionPendienteCount += 1;
        correctivosOptTotalCOP += Math.round((Number(origRcr.correctivesCost12m) || 0) * factorIpc5);
      }
    } else {
      correctivosOptTotalCOP += Math.round((Number(origRcr.correctivesCost12m) || 0) * factorIpc5);
    }
  }

  const rutinasOptCOP = compute5YearBudget({ instruments: clonB, ipcPct: rate }).grandTotalCOP;
  const escenarioOptimizadoCOP =
    rutinasOptCOP + costosVerificacionIntermediaCOP + correctivosOptTotalCOP + costoReposicionRcrCOP;

  // Escenario C: Acuerdo MJM
  const clonC = structuredClone(clonB);
  const descMjm = Number(cfg.descuentoAcuerdoMjmPct) || 0;
  for (const inst of clonC) {
    ['costo_calibracion_est', 'costo_verificacion_est', 'costo_mantenimiento_est', 'costo_calificacion_est'].forEach((k) => {
      if (inst[k] !== undefined) {
        inst[k] = Math.round((Number(inst[k]) || 0) * (1 - descMjm / 100));
      }
    });
  }
  const rutinasC = compute5YearBudget({ instruments: clonC, ipcPct: rate }).grandTotalCOP;
  const verifC = Math.round(costosVerificacionIntermediaCOP * (1 - descMjm / 100));
  const corrC = Math.round(correctivosOptTotalCOP * (1 - descMjm / 100));
  const saasC = Math.round((Number(cfg.tarifaLicenciaSaasMensualCOP) || 0) * 12 * factorIpc5);
  const escenarioAcuerdoMjmCOP = rutinasC + verifC + corrC + costoReposicionRcrCOP + saasC;

  const ahorro5AniosCOP = escenarioActualCOP - escenarioAcuerdoMjmCOP;
  const ahorroPct =
    escenarioActualCOP > 0 ? Math.round((ahorro5AniosCOP / escenarioActualCOP) * 10000) / 100 : 0;

  return {
    escenarioActualCOP,
    escenarioOptimizadoCOP,
    escenarioAcuerdoMjmCOP,
    ahorro5AniosCOP,
    ahorroPct,
    valorReposicionPendienteCount,
    desglose: {
      rutinasActualesCOP,
      correctivosActualesCOP,
      rutinasOptCOP,
      costosVerificacionIntermediaCOP,
      costoReposicionRcrCOP,
      saasC,
    },
  };
}
