import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  FileUp,
  Cpu,
  AlertCircle,
  CheckCircle,
  Zap,
  FileText,
  Microscope,
  Lock,
  X,
  Sparkles,
  Loader2,
  RotateCcw,
  Link2
} from 'lucide-react';
import { useInventoryStore } from '../../store/inventoryStore';
import { useAuthStore } from '../../store/authStore';
import { storage } from '../../config/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { analyzeMetrologyCertificateWithGemini } from '../../services/geminiMetrologyService';
import { evaluateCalibrationCertificate, normalizeMagnitudeEnum } from '../../utils/metrologyCore';

const ALLOWED_IA_ROLES = new Set([
  'superadmin',
  'sys_admin',
  'cliente_admin',
  'admin',
  'cliente_planta',
  'cliente_seccion',
  'mjm_gerente',
  'mjm_admin'
]);

const sanitizePathSegment = (raw, fallback = 'SIN-SERIE') => {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || fallback;
};

const getLocalTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const buildDemoMockResult = (fileName = 'Certificado_Muestra.pdf') => ({
  instrumento: 'Calibrador Pie de Rey Digital',
  marca: 'Mitutoyo',
  modelo: 'CD-6" CSX (Muestra Sandbox)',
  serie: 'DEMO-MJM-2026',
  codigo_interno: 'MJM-DEMO-01',
  rango: '0 - 150 mm',
  resolucion: '0.01 mm',
  unidad: 'mm',
  magnitud_reportada: 'DIMENSIONAL / LONGITUD',
  laboratorio: 'Laboratorio Metrológico Acreditado (Muestra)',
  laboratorio_tipo: 'Acreditado ONAC / Trazable INM',
  certificado_numero: fileName.replace(/\.pdf$/i, '') || 'MJM-DEMO-001',
  fecha_calibracion: getLocalTodayStr(),
  calibrationDate: getLocalTodayStr(),
  patron: 'Bloques Patrón Longitudinales Grado 0 (Trazables INM)',
  norma_referencia: 'JIS B 7507:2022 / ISO 10012 (Vista Demo)',
  grupos_calibracion: [
    {
      id: 'grupo_demo_1',
      funcion: 'Escala de Exteriores',
      intervalo: '0 a 150 mm',
      unidad: 'mm',
      tipo_desviacion: 'error',
      emp_sugerido: 0.02,
      puntos: [
        { nominal: '25.00', patron: 25.0, instrumento: 25.005, error_reportado: 0.005, incertidumbre: 0.009, k: 2 },
        { nominal: '75.00', patron: 75.0, instrumento: 74.9902, error_reportado: -0.0098, incertidumbre: 0.0095, k: 2 },
        { nominal: '150.00', patron: 150.0, instrumento: 150.0, error_reportado: 0.0, incertidumbre: 0.01, k: 2 }
      ]
    }
  ]
});

const VerdictBadge = ({ veredicto }) => {
  const isOk = veredicto === 'Conforme';
  const isDuda = veredicto === 'Zona de Duda';
  const isPending = veredicto === 'Pendiente EMP';
  const cls = isOk
    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
    : isDuda
      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
      : isPending
        ? 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30'
        : 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
  const label = isOk
    ? 'APROBADO (CONFORME)'
    : isDuda
      ? 'ZONA DE DUDA (GUARD BAND)'
      : isPending
        ? 'PENDIENTE EMP'
        : 'REPROBADO (NO CONFORME)';

  return (
    <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border shadow-sm ${cls}`}>
      {isOk ? <CheckCircle size={13} /> : isDuda || isPending ? <AlertCircle size={13} /> : <X size={13} />}
      <span>{label}</span>
    </span>
  );
};

const ISOComparator = ({
  evaluation,
  norma_referencia,
  empOverrides,
  onEmpChange,
  isDemo = false
}) => {
  const { veredicto, aptitud_de_uso, dictamen_parrafo, grupos = [], worstGroup } = evaluation || {};
  const isAprobado = veredicto === 'Conforme';
  const isDuda = veredicto === 'Zona de Duda';

  return (
    <div className="bg-[var(--surface)] border border-[var(--outline-color)]/30 rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-4 border-b border-[var(--outline-color)]/20">
        <div>
          <h3 className="text-xs font-mono font-bold text-[var(--text-main)] uppercase tracking-wider">
            Evaluación de Conformidad (ISO/IEC 17025 & JCGM 106)
          </h3>
          {norma_referencia && (
            <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5">
              Norma de Referencia: <span className="font-semibold text-[var(--text-main)]">{norma_referencia}</span>
            </p>
          )}
        </div>
        <VerdictBadge veredicto={veredicto} />
      </div>

      {worstGroup && (
        <div className="grid grid-cols-3 gap-4 sm:gap-6 text-center">
          <div className="p-3 rounded-xl bg-[var(--surface-alt)]/60 border border-[var(--outline-color)]/10 space-y-1">
            <p className="text-[9px] text-[var(--text-muted)] font-black uppercase tracking-widest opacity-70">Peor Error (|E|)</p>
            <p className="text-base sm:text-lg font-black text-[var(--text-main)] font-mono">
              {worstGroup.worstError} {worstGroup.unidad}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--surface-alt)]/60 border border-[var(--outline-color)]/10 space-y-1">
            <p className="text-[9px] text-[var(--text-muted)] font-black uppercase tracking-widest opacity-70">Incertidumbre (U)</p>
            <p className="text-base sm:text-lg font-black text-[var(--text-muted)] font-mono">
              ± {worstGroup.worstU} {worstGroup.unidad}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--surface-alt)]/60 border border-[var(--outline-color)]/10 space-y-1">
            <p className="text-[9px] text-[var(--text-muted)] font-black uppercase tracking-widest opacity-70">EMP Escala Crítica</p>
            <p className="text-base sm:text-lg font-black text-[var(--text-main)] font-mono">
              {worstGroup.emp ? `± ${worstGroup.emp} ${worstGroup.unidad}` : 'Sin definir'}
            </p>
          </div>
        </div>
      )}

      <div className={`p-4 sm:p-5 rounded-xl border text-left space-y-2.5 transition-all shadow-sm ${
        isAprobado
          ? 'bg-emerald-500/[0.04] border-emerald-500/25'
          : isDuda
            ? 'bg-amber-500/[0.04] border-amber-500/25'
            : 'bg-red-500/[0.04] border-red-500/25'
      }`}>
        <div className="flex items-center justify-between border-b border-black/5 dark:border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="text-[#f7931b]" size={15} />
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-main)]">
              Dictamen Metrológico Determinista
            </span>
          </div>
          <span className="text-[9px] font-mono uppercase px-2 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[var(--text-muted)] font-bold">
            {isDemo ? 'Datos de Demostración (ISO 10012)' : 'Motor Gemini 2.5 + MetrologyCore'}
          </span>
        </div>
        <p className="text-xs sm:text-[13px] text-[var(--text-main)] leading-relaxed font-sans">{dictamen_parrafo}</p>
        {aptitud_de_uso && (
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs font-mono border-t border-black/5 dark:border-white/10">
            <span className="text-[var(--text-muted)] uppercase text-[10px] font-bold">Aptitud Operativa:</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
              isAprobado
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                : isDuda
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-red-500/20 text-red-700 dark:text-red-300'
            }`}>
              {aptitud_de_uso}
            </span>
          </div>
        )}
      </div>

      {/* Tablas por función / escala */}
      <div className="space-y-4">
        {grupos.map((g) => (
          <div key={g.id} className="border border-[var(--outline-color)]/30 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[var(--surface-alt)] border-b border-[var(--outline-color)]/25 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[var(--text-main)]">
                  {g.funcion} {g.intervalo ? `· ${g.intervalo}` : ''}
                </p>
                <p className="text-[10px] font-mono text-[var(--text-muted)]">
                  Unidad: {g.unidad || 'N/A'} · Fuente: {g.tipo_desviacion === 'correccion' ? 'Corrección (signo invertido)' : 'Error / Sesgo directo'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[10px] font-mono font-bold uppercase text-[var(--text-muted)]">
                  EMP (±{g.unidad || 'u'}):
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={isDemo}
                  value={empOverrides[g.id] ?? (g.emp ?? '')}
                  onChange={(e) => onEmpChange(g.id, e.target.value)}
                  placeholder="Ej: 0.02"
                  className="w-24 px-2 py-1 text-xs font-mono bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-md text-[var(--text-main)]"
                />
                <VerdictBadge veredicto={g.veredicto} />
              </div>
            </div>

            {g.puntos.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-alt)]/60 text-[8px] font-black text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--outline-color)]/25">
                    <tr>
                      <th className="p-2.5">Nominal</th>
                      <th className="p-2.5">Patrón</th>
                      <th className="p-2.5">Instrumento</th>
                      <th className="p-2.5 text-right">Error Norm. (E)</th>
                      <th className="p-2.5 text-right">Incert. (U)</th>
                      <th className="p-2.5 text-right">|E| + U</th>
                      <th className="p-2.5 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--outline-color)]/20 font-medium text-[var(--text-main)]">
                    {g.puntos.map((p, idx) => {
                      const isBad = p.declaracion === 'No Conforme';
                      const isWarn = p.declaracion === 'Zona de Duda';
                      return (
                        <tr key={idx} className={isBad ? 'bg-red-500/5' : isWarn ? 'bg-amber-500/5' : ''}>
                          <td className="p-2.5 font-mono">{p.nominal}</td>
                          <td className="p-2.5 font-mono">{p.patron}</td>
                          <td className="p-2.5 font-mono">{p.instrumento}</td>
                          <td className={`p-2.5 text-right font-mono font-bold ${isBad ? 'text-red-500' : ''}`}>
                            {p.errorVal} {g.unidad}
                          </td>
                          <td className="p-2.5 text-right font-mono text-[var(--text-muted)]">
                            ±{p.incertidumbreVal} {g.unidad}
                          </td>
                          <td className="p-2.5 text-right font-mono">
                            {p.totalDev} {g.unidad}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                              p.declaracion === 'Conforme'
                                ? 'bg-emerald-500/10 text-emerald-500'
                                : p.declaracion === 'Zona de Duda'
                                  ? 'bg-amber-500/10 text-amber-500'
                                  : p.declaracion === 'Pendiente EMP'
                                    ? 'bg-slate-500/10 text-slate-400'
                                    : 'bg-red-500/10 text-red-500'
                            }`}>
                              {p.declaracion}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default function IAVerificationLab() {
  const { tenant, user, isDemoMode, isSuperAdmin } = useAuthStore();
  const isDemo = Boolean(
    isDemoMode ||
    (!isSuperAdmin && (
      user?.rol === 'demo' ||
      user?.id === 'sandbox-guest-001' ||
      user?.id === 'sandbox-dev-001' ||
      tenant?.id === 'sandboxdemo'
    ))
  );

  const canAnalyzeAndSave = isDemo || isSuperAdmin || ALLOWED_IA_ROLES.has(user?.rol);

  const { instruments, addInstrument, updateInstrument, addActivity, loadInstruments } = useInventoryStore();
  const [status, setStatus] = useState('idle');
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [parsedData, setParsedData] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);

  // Vinculación a instrumento real + parámetros deterministas
  const [linkedInstrumentId, setLinkedInstrumentId] = useState('');
  const [reglaDecision, setReglaDecision] = useState('guard_band');
  const [empOverrides, setEmpOverrides] = useState({});

  // Modo Demo & Paywall Esmerilado
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [leadForm, setLeadForm] = useState({ nombre: '', empresa: '', email: '', whatsapp: '' });
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);
  const [leadSubmittedSuccess, setLeadSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem('mjm_demo_unlocked') === 'true') {
      setIsUnlocked(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (tenant?.id) {
      const unsub = loadInstruments(tenant.id);
      return () => {
        if (unsub) unsub();
      };
    }
  }, [tenant?.id, loadInstruments]);

  const linkedInstrument = useMemo(
    () => instruments.find((i) => i.id === linkedInstrumentId) || null,
    [instruments, linkedInstrumentId]
  );

  const evaluation = useMemo(() => {
    if (!parsedData) return null;
    return evaluateCalibrationCertificate(parsedData, {
      empOverrides,
      defaultEmp: linkedInstrument?.tolerancia_proceso ?? null,
      reglaDecision
    });
  }, [parsedData, empOverrides, linkedInstrument, reglaDecision]);

  const handleEmpChange = (groupId, value) => {
    setEmpOverrides((prev) => ({ ...prev, [groupId]: value }));
  };

  const handleFileUpload = async (e) => {
    if (!canAnalyzeAndSave) {
      alert('Tu rol actual es de solo lectura en el Laboratorio de Verificación IA.');
      return;
    }
    const file = e.target.files?.[0] || e.dataTransfer?.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Por favor selecciona un archivo PDF de certificado metrológico válido.');
      return;
    }

    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setSelectedFile(file);
    setPdfUrl(URL.createObjectURL(file));
    setStatus('scanning');
    setAnalysisError(null);
    setEmpOverrides({});

    try {
      if (isDemo) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        setParsedData(buildDemoMockResult(file.name));
        setStatus('verified');
        return;
      }

      const extracted = await analyzeMetrologyCertificateWithGemini(file);
      setParsedData(extracted);

      // Auto-vincular instrumento por serie o codigoMJM si existe en inventario
      const match = instruments.find(
        (i) =>
          (extracted.serie && i.serie && i.serie.toLowerCase() === extracted.serie.toLowerCase()) ||
          (extracted.codigo_interno && (i.codigoMJM || i.codigo)?.toLowerCase() === extracted.codigo_interno.toLowerCase())
      );
      if (match) {
        setLinkedInstrumentId(match.id);
      } else {
        setLinkedInstrumentId('');
      }

      setStatus('verified');
    } catch (err) {
      console.error('Error analizando certificado con Gemini:', err);
      setAnalysisError(err.message || 'Error procesando el certificado con el motor de IA.');
      setStatus('error');
    }
  };

  const handleReset = () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setStatus('idle');
    setSelectedFile(null);
    setPdfUrl(null);
    setParsedData(null);
    setAnalysisError(null);
    setLinkedInstrumentId('');
    setEmpOverrides({});
  };

  const handleLeadSubmit = async (e) => {
    e.preventDefault();
    setIsSubmittingLead(true);
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../../config/firebase');

      await addDoc(collection(db, 'leads_demo'), {
        nombre: leadForm.nombre,
        empresa: leadForm.empresa,
        email: leadForm.email,
        whatsapp: leadForm.whatsapp,
        instrumento: parsedData?.instrumento || 'Instrumento de Muestra',
        certificadoNombre: selectedFile?.name || 'Certificado Demo',
        veredicto: evaluation?.veredicto || 'Conforme',
        fecha: new Date().toISOString(),
        timestamp: serverTimestamp()
      });
    } catch (err) {
      console.warn('Aviso al registrar lead en Firestore:', err);
    } finally {
      setIsUnlocked(true);
      setLeadSubmittedSuccess(true);
      setIsLeadModalOpen(false);
      sessionStorage.setItem('mjm_demo_unlocked', 'true');
      setIsSubmittingLead(false);
    }
  };

  const handleSaveResults = async () => {
    if (!canAnalyzeAndSave) return;
    if (isDemo && !isUnlocked) {
      setIsLeadModalOpen(true);
      return;
    }
    if (isDemo && isUnlocked) {
      alert(`Simulación exitosa: Parámetros del certificado vinculados virtualmente a la hoja de vida de ${parsedData.instrumento}.`);
      return;
    }
    if (!parsedData || !evaluation || !tenant?.id) return;
    if (evaluation.veredicto === 'Pendiente EMP') {
      alert('Define al menos un EMP de proceso válido en las tablas antes de guardar el dictamen.');
      return;
    }

    setIsSaving(true);
    try {
      let certificateUrl = null;
      if (selectedFile) {
        const safeSerie = sanitizePathSegment(parsedData.serie);
        const safeName = sanitizePathSegment(selectedFile.name, 'certificado.pdf');
        const fileRef = ref(storage, `tenants/${tenant.id}/certificates/${safeSerie}/${Date.now()}_${safeName}`);
        const uploadResult = await uploadBytes(fileRef, selectedFile);
        certificateUrl = await getDownloadURL(uploadResult.ref);
      }

      const numericEmp = Number(evaluation.criterio_valor);
      const finalEmp = Number.isFinite(numericEmp) && numericEmp > 0 ? numericEmp : 0.05;

      const newCalibrationLog = {
        fecha: parsedData.fecha_calibracion || getLocalTodayStr(),
        tipo: 'Calibración',
        laboratorio: parsedData.laboratorio || 'MJM IA Lab',
        certificado_numero: parsedData.certificado_numero || 'N/A',
        error: evaluation.error_maximo,
        incertidumbre: evaluation.incertidumbre,
        certificado_url: certificateUrl,
        declaracion_conformidad: evaluation.veredicto
      };

      let instrumentId = linkedInstrument?.id;
      let finalCode = linkedInstrument?.codigoMJM || linkedInstrument?.codigo || '';

      if (!linkedInstrument) {
        let nextNum = 1;
        const numbers = instruments
          .map((i) => {
            const match = (i.codigoMJM || i.codigo || '').match(/\d+/);
            return match ? parseInt(match[0], 10) : 0;
          })
          .filter((n) => n > 0);
        if (numbers.length > 0) nextNum = Math.max(...numbers) + 1;

        finalCode = parsedData.codigo_interno || `MJM-${String(nextNum).padStart(3, '0')}`;
        const newInstData = {
          nombre: parsedData.instrumento,
          marca: parsedData.marca,
          modelo: parsedData.modelo,
          serie: parsedData.serie,
          codigo: finalCode,
          codigoMJM: finalCode,
          ubicacion: 'Área de Calidad (Auto-registro)',
          magnitud: normalizeMagnitudeEnum(parsedData.magnitud_reportada, evaluation.unidad),
          rango_medicion: parsedData.rango || 'Sin especificar',
          resolucion: parsedData.resolucion || 'Sin especificar',
          unidad_medida: evaluation.unidad || parsedData.unidad || '',
          tolerancia_proceso: finalEmp,
          riesgo_operativo: 'Alta',
          estado: evaluation.veredicto === 'Conforme' ? 'Operativo' : 'No Conforme',
          archivado: false,
          certificado_url: certificateUrl,
          historial: [newCalibrationLog],
          rutinas: {
            calibracion: true,
            calibracion_frecuencia: 12,
            calibracion_fecha_inicial: parsedData.fecha_calibracion || getLocalTodayStr(),
            calibracion_anos: 5
          }
        };

        instrumentId = await addInstrument(newInstData);
        alert(`Instrumento registrado en Inventario (${finalCode}) con dictamen ${evaluation.veredicto}.`);
      } else {
        const currentHistorial = linkedInstrument.historial || [];
        await updateInstrument(tenant.id, instrumentId, {
          tolerancia_proceso: finalEmp,
          estado: evaluation.veredicto === 'Conforme' ? 'Operativo' : 'No Conforme',
          certificado_url: certificateUrl,
          historial: [newCalibrationLog, ...currentHistorial]
        });
        alert(`Confirmación metrológica completada: certificado vinculado a ${finalCode}.`);
      }

      if (evaluation.veredicto === 'No Conforme' && instrumentId) {
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        const y = nextWeek.getFullYear();
        const m = String(nextWeek.getMonth() + 1).padStart(2, '0');
        const d = String(nextWeek.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;

        await addActivity({
          tenantId: tenant.id,
          instrumentId,
          instrumentNombre: linkedInstrument?.nombre || parsedData.instrumento,
          codigoMJM: finalCode,
          tipo: 'Mantenimiento',
          subtipo_mantenimiento: 'Correctivo',
          estado: 'todo',
          fechaProgramada: dateStr,
          priority: 'high',
          ...(linkedInstrument?.planta_id ? { planta_id: linkedInstrument.planta_id } : {}),
          ...(linkedInstrument?.es_simulado !== undefined ? { es_simulado: linkedInstrument.es_simulado } : {}),
          notas: `ACCIÓN CORRECTIVA ISO 10012: Calibración No Conforme (${evaluation.error_maximo} + ${evaluation.incertidumbre} vs EMP ±${finalEmp} ${evaluation.unidad}).`
        });
        alert(`Se programó automáticamente un Mantenimiento Correctivo con plazo al ${dateStr}.`);
      }

      handleReset();
    } catch (err) {
      console.error('Error guardando confirmación metrológica:', err);
      alert(`Error al guardar los resultados: ${err.message || 'Verifica permisos o conexión a Storage/Firestore.'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const onDragOver = useCallback((e) => {
    e.preventDefault();
  }, []);

  return (
    <div className="space-y-8 pt-3.5 sm:pt-5">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-slate-200 dark:border-zinc-800 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300 rounded text-[10px] font-mono font-medium uppercase tracking-wider border border-slate-200 dark:border-zinc-700">
              Aseguramiento Metrológico Digital
            </span>
          </div>
          <h1 className="font-space font-bold text-slate-900 dark:text-white text-2xl md:text-3xl tracking-tight">
            Confirmación Metrológica <span className="text-mjm-navy dark:text-[#f7931b]">Automatizada</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl font-normal leading-relaxed">
            Extracción multimodal de tablas multi-escala y cálculo determinista ISO 10012 / JCGM 106 contra el EMP real de tu proceso.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 shadow-sm">
          <Cpu size={15} className="text-[#f7931b]" />
          <span className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200">
            Gemini 2.5 + MetrologyCore
          </span>
        </div>
      </header>

      {!canAnalyzeAndSave && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium">
          Tu rol ({user?.rol}) tiene acceso de solo lectura en el Laboratorio de Verificación IA.
        </div>
      )}

      <div className="grid grid-cols-12 gap-6 min-h-[560px]">
        <section className={`col-span-12 ${status !== 'idle' ? 'lg:col-span-5' : 'lg:col-span-8'} flex flex-col gap-6 transition-all duration-500`}>
          {status === 'idle' ? (
            <div
              onDragOver={onDragOver}
              onDrop={handleFileUpload}
              className="relative flex-1 bg-white dark:bg-zinc-900 border-2 border-dashed border-slate-200 dark:border-zinc-800 hover:border-mjm-navy dark:hover:border-[#f7931b] transition-all duration-300 rounded-xl flex flex-col items-center justify-center overflow-hidden min-h-[460px] shadow-sm"
            >
              <input type="file" id="pdf-input" className="hidden" accept=".pdf" onChange={handleFileUpload} disabled={!canAnalyzeAndSave} />
              <div className="relative z-20 text-center px-8 py-10 w-full flex flex-col items-center justify-center">
                <label htmlFor="pdf-input" className="w-16 h-16 bg-slate-50 dark:bg-zinc-800 rounded-xl flex items-center justify-center mb-5 border border-slate-200 dark:border-zinc-700 group cursor-pointer hover:border-mjm-navy dark:hover:border-[#f7931b] transition-all shadow-sm">
                  <FileUp size={28} className="text-mjm-navy dark:text-[#f7931b] group-hover:scale-110 transition-transform" />
                </label>
                <h2 className="font-space font-bold text-slate-900 dark:text-white text-xl tracking-tight mb-2">Cargar Certificado de Calibración</h2>
                <p className="text-slate-500 dark:text-slate-400 text-xs mb-6 max-w-sm mx-auto leading-relaxed">
                  Arrastre el certificado PDF emitido por el laboratorio ONAC/INM para extraer las tablas y evaluar conformidad contra tu EMP.
                </p>
                <label htmlFor="pdf-input" className="px-5 py-2.5 bg-mjm-navy hover:bg-[#1a3857] text-white font-semibold text-xs rounded-lg shadow-sm transition-all cursor-pointer">
                  Seleccionar Certificado PDF
                </label>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col shadow-sm h-full min-h-[550px] relative">
              <div className="flex justify-between items-center px-3 py-2 border-b border-slate-100 dark:border-zinc-800 mb-3">
                <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2 truncate">
                  <FileText size={15} className="text-[#f7931b] shrink-0" /> {selectedFile?.name}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {pdfUrl && status === 'verified' && (
                    <button
                      onClick={() => setIsPdfModalOpen(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#f7931b] hover:bg-[#e58212] text-white text-[11px] font-semibold rounded-md shadow-sm transition-all cursor-pointer"
                    >
                      <FileText size={13} /> Pantalla Completa
                    </button>
                  )}
                  {(status === 'verified' || status === 'error') && (
                    <button onClick={handleReset} className="p-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-md text-slate-400 hover:text-red-500 transition-all cursor-pointer" title="Reiniciar">
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {status === 'scanning' ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-5">
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 3, repeat: Infinity, ease: 'linear' }} className="p-5 bg-slate-100 dark:bg-zinc-800 rounded-xl text-[#f7931b] shadow-sm">
                    <Microscope size={36} />
                  </motion.div>
                  <h3 className="text-sm font-space font-semibold text-slate-800 dark:text-slate-200 tracking-tight uppercase">
                    Extrayendo Tablas Metrológicas...
                  </h3>
                  <div className="h-1.5 w-48 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden border border-slate-200 dark:border-zinc-700">
                    <motion.div initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: 3 }} className="h-full bg-[#f7931b]" />
                  </div>
                </div>
              ) : (
                <div className="flex-1 w-full h-[540px] overflow-hidden rounded-lg bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
                  <iframe src={pdfUrl} className="w-full h-full border-none" title="PDF Visor" />
                </div>
              )}
            </div>
          )}
        </section>

        <aside className={`col-span-12 ${status !== 'idle' ? 'lg:col-span-7' : 'lg:col-span-4'} flex flex-col gap-6 transition-all duration-500`}>
          {status === 'idle' ? (
            <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-slate-200 dark:border-zinc-800 h-full flex flex-col justify-between shadow-sm min-h-[460px]">
              <div className="flex items-center gap-3 mb-5 border-b border-slate-100 dark:border-zinc-800 pb-4">
                <div className="w-10 h-10 bg-mjm-navy text-white rounded-lg flex items-center justify-center shadow-sm">
                  <Cpu size={20} className="text-white" />
                </div>
                <div>
                  <h3 className="font-space font-bold text-slate-900 dark:text-white text-sm">Parámetros del Certificado</h3>
                  <p className="text-[9px] font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider">Lectura Trazable de Certificado</p>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 opacity-40 gap-2 text-slate-400">
                <FileText size={40} />
                <p className="text-xs font-medium">Ningún certificado cargado aún</p>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-800 rounded-lg text-slate-500 dark:text-slate-400">
                <p className="text-[11px] leading-relaxed font-normal">
                  Soporta certificados mono-magnitud y multi-escala (eléctrica, presión, humedad, dimensional), tablas transpuestas y regla JCGM 106.
                </p>
              </div>
            </div>
          ) : status === 'error' ? (
            <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-red-200 dark:border-red-900/50 shadow-sm space-y-4">
              <div className="flex items-center gap-3 pb-3.5 border-b border-red-100 dark:border-red-900/30">
                <div className="w-10 h-10 bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 rounded-lg flex items-center justify-center shadow-sm">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="font-space font-bold text-red-700 dark:text-red-400 text-sm">Error en Confirmación Metrológica IA</h3>
                  <p className="text-[9px] font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider">Diagnóstico de Procesamiento</p>
                </div>
              </div>
              <div className="p-4 bg-red-50 dark:bg-red-950/20 border border-red-200/60 dark:border-red-900/40 rounded-lg text-xs text-red-700 dark:text-red-300 leading-relaxed font-mono">
                {analysisError || 'No se pudo interpretar el archivo PDF o no contiene datos metrológicos legibles.'}
              </div>
              <button
                onClick={handleReset}
                className="w-full py-2.5 px-4 bg-slate-900 dark:bg-zinc-800 hover:bg-slate-800 dark:hover:bg-zinc-700 text-white font-semibold text-xs rounded-lg shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer font-space"
              >
                <RotateCcw size={14} />
                <span>Reintentar con otro Certificado</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-slate-200 dark:border-zinc-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-mjm-navy text-white rounded-md shadow-sm flex items-center justify-center">
                      <Cpu size={16} className="text-white" />
                    </div>
                    <h3 className="font-space font-bold text-slate-900 dark:text-white text-sm">Parámetros del Certificado</h3>
                  </div>
                  {status === 'verified' && canAnalyzeAndSave && (
                    <button
                      onClick={handleSaveResults}
                      disabled={isSaving}
                      className="px-3.5 py-1.5 bg-mjm-navy hover:bg-[#1a3857] text-white text-[10px] font-semibold uppercase tracking-wider rounded-md shadow-sm transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isSaving ? 'Guardando...' : isDemo && !isUnlocked ? (
                        <>
                          <Sparkles size={12} className="text-[#f7931b]" />
                          <span>Desbloquear Análisis</span>
                        </>
                      ) : 'Confirmar e Integrar'}
                    </button>
                  )}
                </div>

                {/* Vinculación a instrumento y regla de decisión */}
                {status === 'verified' && !isDemo && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-700/60">
                    <div>
                      <label className="text-[9px] font-mono font-bold uppercase text-slate-500 flex items-center gap-1 mb-1">
                        <Link2 size={11} /> Vincular a Instrumento del Inventario
                      </label>
                      <select
                        value={linkedInstrumentId}
                        onChange={(e) => setLinkedInstrumentId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-white"
                      >
                        <option value="">+ Crear nuevo instrumento en Inventario</option>
                        {instruments.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {(inst.codigoMJM || inst.codigo || 'S/C')} · {inst.nombre} (EMP: {inst.tolerancia_proceso ?? 'N/A'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] font-mono font-bold uppercase text-slate-500 block mb-1">
                        Regla de Decisión (ISO 10012 / JCGM 106)
                      </label>
                      <select
                        value={reglaDecision}
                        onChange={(e) => setReglaDecision(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-white"
                      >
                        <option value="guard_band">Banda de Guarda (|E| + U ≤ EMP)</option>
                        <option value="simple">Regla Simple (|E| ≤ EMP)</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3 text-xs font-medium">
                  {[
                    { label: 'Instrumento', val: parsedData?.instrumento || 'N/A' },
                    { label: 'Marca / Modelo', val: `${parsedData?.marca || 'N/A'} · ${parsedData?.modelo || 'N/A'}` },
                    { label: 'Serie / Serial', val: parsedData?.serie || 'N/A' },
                    { label: 'Laboratorio Emisor', val: parsedData?.laboratorio || 'N/A' },
                    { label: 'Certificado N°', val: parsedData?.certificado_numero || 'N/A' },
                    { label: 'Fecha Calibración', val: parsedData?.fecha_calibracion || 'N/A' }
                  ].map((insight, i) => (
                    <div key={i} className="min-w-0 border-b border-slate-100 dark:border-zinc-800/80 pb-2">
                      <p className="text-[9px] font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-0.5">{insight.label}</p>
                      <p className="text-xs font-semibold truncate text-slate-800 dark:text-slate-200">{insight.val}</p>
                    </div>
                  ))}
                </div>
              </div>

              {status === 'verified' && parsedData && evaluation && (
                <div className="relative">
                  {isDemo && !isUnlocked ? (
                    <div className="relative rounded-2xl overflow-hidden border border-[#f7931b]/30">
                      <div className="filter blur-[3px] opacity-90 select-none pointer-events-none">
                        <ISOComparator
                          evaluation={evaluation}
                          norma_referencia={parsedData.norma_referencia}
                          empOverrides={empOverrides}
                          onEmpChange={handleEmpChange}
                          isDemo={isDemo}
                        />
                      </div>
                      <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/15 dark:bg-black/35 backdrop-blur-[1px]">
                        <div className="p-6 text-center bg-white/95 dark:bg-zinc-900/95 border border-slate-200 dark:border-zinc-700/80 rounded-2xl shadow-2xl max-w-sm w-full backdrop-blur-xl">
                          <div className="w-11 h-11 rounded-xl bg-mjm-navy dark:bg-zinc-800 text-[#f7931b] flex items-center justify-center shadow-md border border-[#f7931b]/30 mx-auto mb-3">
                            <Lock size={20} className="text-[#f7931b]" />
                          </div>
                          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#f7931b]/15 text-[#f7931b] border border-[#f7931b]/30 text-[9px] font-mono font-bold uppercase tracking-wider mb-2">
                            <Zap size={11} />
                            <span>Recurso Premium · Motor IA ISO 10012</span>
                          </div>
                          <h4 className="font-space font-bold text-slate-900 dark:text-white text-sm leading-tight mb-2">
                            Matriz de Tolerancias y Dictamen Automatizado
                          </h4>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mb-4 leading-relaxed font-normal">
                            El Sandbox muestra una vista previa protegida. Ingrese sus datos para desbloquear la matriz de ejemplo o solicitar acceso al análisis real.
                          </p>
                          <button
                            onClick={() => setIsLeadModalOpen(true)}
                            className="w-full py-3 px-5 bg-[#f7931b] hover:bg-orange-500 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer font-space"
                          >
                            <Sparkles size={14} />
                            <span>DESBLOQUEAR ANÁLISIS COMPLETO</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {leadSubmittedSuccess && (
                        <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                          <CheckCircle size={16} /> ¡Vista de demostración desbloqueada!
                        </div>
                      )}
                      <ISOComparator
                        evaluation={evaluation}
                        norma_referencia={parsedData.norma_referencia}
                        empOverrides={empOverrides}
                        onEmpChange={handleEmpChange}
                        isDemo={isDemo}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* PDF Fullscreen Modal */}
      {isPdfModalOpen && pdfUrl && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 md:p-6">
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-2xl w-full h-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-zinc-800">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="text-[#f7931b]" size={18} />
                <h3 className="font-space font-bold text-slate-900 dark:text-white text-xs tracking-wider uppercase">
                  Visor del Certificado de Calibración
                </h3>
              </div>
              <button
                onClick={() => setIsPdfModalOpen(false)}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                title="Cerrar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-zinc-950 p-2 relative">
              <iframe src={pdfUrl} className="w-full h-full rounded-lg border border-slate-200 dark:border-zinc-800 shadow-inner" title="Visor de PDF Expandido" />
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CAPTURA DE LEADS */}
      {isLeadModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-800/50 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-mjm-navy text-[#f7931b] flex items-center justify-center shadow-md border border-white/10">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h3 className="font-space font-bold text-slate-900 dark:text-white text-base">Desbloquear Análisis Metrológico</h3>
                  <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Acceso Instantáneo · Sin Costo de Licencia</p>
                </div>
              </div>
              <button onClick={() => setIsLeadModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleLeadSubmit} className="p-6 space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/20 p-3.5 rounded-xl text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-normal">
                Ingrese los datos de su planta o empresa para retirar el esmerilado de protección y visualizar la matriz de errores e incertidumbre.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Nombre Completo *</label>
                  <input type="text" required placeholder="Ing. Carlos Rodríguez" value={leadForm.nombre} onChange={(e) => setLeadForm({ ...leadForm, nombre: e.target.value })} className="w-full h-10 px-3.5 bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Empresa / Planta Industrial *</label>
                  <input type="text" required placeholder="Ej: Lácteos del Norte S.A." value={leadForm.empresa} onChange={(e) => setLeadForm({ ...leadForm, empresa: e.target.value })} className="w-full h-10 px-3.5 bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-900 dark:text-white" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Correo Corporativo *</label>
                  <input type="email" required placeholder="calidad@empresa.com" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} className="w-full h-10 px-3.5 bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">WhatsApp / Celular *</label>
                  <input type="tel" required placeholder="+57 300 123 4567" value={leadForm.whatsapp} onChange={(e) => setLeadForm({ ...leadForm, whatsapp: e.target.value })} className="w-full h-10 px-3.5 bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs text-slate-900 dark:text-white" />
                </div>
              </div>
              <div className="pt-3 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setIsLeadModalOpen(false)} className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  Cerrar
                </button>
                <button type="submit" disabled={isSubmittingLead} className="px-5 py-2.5 rounded-lg bg-[#f7931b] hover:bg-orange-500 text-zinc-950 font-black text-xs uppercase tracking-wider shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50 font-space">
                  {isSubmittingLead ? <><Loader2 className="animate-spin" size={14} /><span>Verificando...</span></> : <><Sparkles size={14} /><span>Desbloquear Matriz Completa</span></>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
