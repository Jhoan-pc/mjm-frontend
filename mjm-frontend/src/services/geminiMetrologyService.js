// src/services/geminiMetrologyService.js
// Adaptador limpio de extracción documental multimodal (Cloud Function proxy + fallback DEV local)
// La IA SOLO extrae datos y tablas numéricas puras; la decisión ISO 10012 / JCGM 106 corre en metrologyCore.js.

import { getFunctions, httpsCallable } from 'firebase/functions';
import app from '../config/firebase';

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

export const EXTRACTION_PROMPT = `Actúa como un Extractor Forense de Datos de Certificados de Calibración ISO/IEC 17025.
Tu ÚNICA tarea es leer visualmente las páginas del PDF y extraer los datos impresos en JSON estricto.
NO calcules veredictos de conformidad, NO inventes tolerancias ni opines.

REGLAS CRÍTICAS DE EXTRACCIÓN:
1. Lee EXCLUSIVAMENTE las columnas y celdas VISIBLES en las tablas impresas. Ignora cualquier texto o columna oculta/fantasma fuera de los bordes de la tabla.
2. Convierte comas decimales (ej. "0,0098") a números JSON puros (0.0098). Prohibido incluir unidades o "±" dentro de campos numéricos.
3. Soporta tanto tablas verticales como tablas horizontales transpuestas (donde Vn, Error, ±U, k son filas).
4. Si el certificado tiene múltiples funciones, subtablas o escalas con unidades distintas (ej. Tensión DC en mV/V, Resistencia en Ω/kΩ/MΩ, o Exteriores/Interiores), crea UN objeto dentro de "grupos_calibracion" por cada tabla o cambio de unidad/escala.
5. Identifica exactamente si la columna reporta "error" (Error / Sesgo / ΔP) o "correccion" (Corrección a la indicación):
   - tipo_desviacion: "error" o "correccion".

Devuelve EXCLUSIVAMENTE un JSON con esta estructura exacta:
{
  "instrumento": "string",
  "marca": "string",
  "modelo": "string",
  "serie": "string",
  "codigo_interno": "string",
  "rango": "string",
  "resolucion": "string",
  "unidad": "string",
  "magnitud_reportada": "string",
  "laboratorio": "string",
  "laboratorio_tipo": "Acreditado | Trazable",
  "certificado_numero": "string",
  "fecha_calibracion": "YYYY-MM-DD",
  "patron": "string",
  "norma_referencia": "string",
  "grupos_calibracion": [
    {
      "id": "grupo_1",
      "funcion": "string",
      "intervalo": "string",
      "unidad": "string",
      "tipo_desviacion": "error | correccion",
      "emp_sugerido": null,
      "puntos": [
        {
          "nominal": "string",
          "patron": 0,
          "instrumento": 0,
          "error_reportado": 0,
          "incertidumbre": 0,
          "k": 2
        }
      ]
    }
  ]
}`;

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string' && result.includes(',')) {
        resolve(result.split(',')[1]);
      } else {
        reject(new Error('Error leyendo el archivo PDF en Base64.'));
      }
    };
    reader.onerror = (error) => reject(error);
  });
}

export function normalizeExtractedCertificate(raw = {}, modelUsed = 'gemini-2.5-flash') {
  const rawGroups = Array.isArray(raw.grupos_calibracion) ? raw.grupos_calibracion : [];
  const grupos_calibracion = rawGroups.map((g, idx) => ({
    id: g.id || `grupo_${idx + 1}`,
    funcion: g.funcion || 'Calibración General',
    intervalo: g.intervalo || raw.rango || '',
    unidad: g.unidad || raw.unidad || '',
    tipo_desviacion: g.tipo_desviacion === 'correccion' ? 'correccion' : 'error',
    emp_sugerido: typeof g.emp_sugerido === 'number' && Number.isFinite(g.emp_sugerido) ? g.emp_sugerido : null,
    puntos: Array.isArray(g.puntos) ? g.puntos : [],
  }));

  return {
    instrumento: raw.instrumento || 'Instrumento de Medición',
    marca: raw.marca || 'Sin especificar',
    modelo: raw.modelo || 'Sin especificar',
    serie: raw.serie || 'S/N',
    codigo_interno: raw.codigo_interno || '',
    rango: raw.rango || '',
    resolucion: raw.resolucion || '',
    unidad: raw.unidad || (grupos_calibracion[0]?.unidad || ''),
    magnitud_reportada: raw.magnitud_reportada || '',
    laboratorio: raw.laboratorio || 'Laboratorio Metrológico',
    laboratorio_tipo: raw.laboratorio_tipo || 'Acreditado',
    certificado_numero: raw.certificado_numero || 'N/A',
    fecha_calibracion: raw.fecha_calibracion || '',
    calibrationDate: raw.fecha_calibracion || '',
    patron: raw.patron || 'Patrón Trazable INM/SI',
    norma_referencia: raw.norma_referencia || 'ISO/IEC 17025:2017 / JCGM 106:2012',
    grupos_calibracion,
    modelUsed,
  };
}

async function analyzeWithDevFallback(base64Pdf) {
  const devKey = (import.meta.env?.VITE_GEMINI_API_KEY || '').trim();
  if (!import.meta.env?.DEV || !devKey) {
    throw new Error('Proxy backend no disponible y no hay clave DEV configurada.');
  }

  let lastError = null;
  for (const model of FALLBACK_MODELS) {
    try {
      const response = await fetch(`${GEMINI_ENDPOINT_BASE}/${model}:generateContent?key=${devKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'application/pdf', data: base64Pdf } },
                { text: EXTRACTION_PROMPT },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.0,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${response.status} en ${model}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía del modelo Gemini.');

      const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      return normalizeExtractedCertificate(JSON.parse(cleanJson), `${model} (DEV)`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Error en extracción DEV con Gemini.');
}

/**
 * Envía el PDF al proxy seguro en Cloud Functions v2 (`analyzeMetrologyCertificate`).
 * En entorno local DEV, si la Cloud Function aún no está desplegada, usa fallback DEV si existe VITE_GEMINI_API_KEY.
 */
export async function analyzeMetrologyCertificateWithGemini(file) {
  const base64Pdf = await fileToBase64(file);

  try {
    const functions = getFunctions(app, 'us-central1');
    const callable = httpsCallable(functions, 'analyzeMetrologyCertificate');
    const result = await callable({ pdfBase64: base64Pdf, fileName: file.name });
    const data = result?.data || {};
    if (!data.extracted) {
      throw new Error('La Cloud Function no devolvió datos extraídos.');
    }
    return normalizeExtractedCertificate(data.extracted, data.modelUsed || 'gemini-2.5-flash');
  } catch (proxyErr) {
    const code = proxyErr?.code || '';
    if (code === 'functions/permission-denied' || code === 'functions/unauthenticated' || code === 'functions/invalid-argument') {
      throw new Error(proxyErr.message || 'Acceso denegado o archivo inválido.');
    }
    if (import.meta.env?.DEV && (import.meta.env?.VITE_GEMINI_API_KEY || '').trim()) {
      console.warn('[GeminiProxy] Cloud Function no alcanzada en DEV, usando fallback local:', proxyErr.message);
      return analyzeWithDevFallback(base64Pdf);
    }
    throw new Error(proxyErr.message || 'No se pudo procesar el certificado en el servidor de IA.');
  }
}
