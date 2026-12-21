const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const { calculateNextRoutineDate } = require("./dateUtils");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { randomUUID } = require("node:crypto");
const {
  MJM_INTERNAL_TENANT_ID,
  MJM_INTERNAL_ROLES,
  RESERVED_TENANT_SLUGS,
  resolveCallerContext,
  assertRoleHierarchy,
} = require("./authz");

initializeApp();
const db = getFirestore();
const geminiApiKey = defineSecret("GEMINI_API_KEY");

const ALLOWED_ROLES = new Set([
  "superadmin",
  "sys_admin",
  "cliente_admin",
  "admin",
  "cliente_planta",
  "cliente_seccion",
  "comandante_bi",
  "operador_panol",
  "operador",
  "mjm_gerente",
  "mjm_admin",
  "mjm_asistente",
  "mjm_apoyo",
  "mjm_contadora",
]);

const MAX_PDF_BYTES = 12 * 1024 * 1024;
const GEMINI_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];
const GEMINI_ENDPOINT_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const EXTRACTION_PROMPT = `Actúa como un Extractor Forense de Datos de Certificados de Calibración ISO/IEC 17025.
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

const ALLOWED_IA_ROLES = new Set([
  "superadmin",
  "sys_admin",
  "cliente_admin",
  "admin",
  "cliente_planta",
  "cliente_seccion",
  "mjm_gerente",
  "mjm_admin",
]);

async function resolveCallerAuthorization(auth) {
  const caller = await resolveCallerContext(db, auth);
  if (caller.isSuperAdmin) return { allowed: true, rol: "superadmin" };
  if (!caller.rol || !ALLOWED_IA_ROLES.has(caller.rol)) {
    throw new HttpsError(
      "permission-denied",
      `El rol '${caller.rol || "desconocido"}' no tiene permisos para ejecutar análisis IA de certificados.`
    );
  }
  return { allowed: true, rol: caller.rol };
}

exports.analyzeMetrologyCertificate = onCall(
  {
    region: "us-central1",
    memory: "512MiB",
    timeoutSeconds: 120,
    secrets: [geminiApiKey],
    cors: true,
  },
  async (request) => {
    await resolveCallerAuthorization(request.auth);

    const { pdfBase64, fileName } = request.data || {};
    if (typeof pdfBase64 !== "string" || pdfBase64.trim().length === 0) {
      throw new HttpsError("invalid-argument", "Se requiere 'pdfBase64' en Base64 válido.");
    }

    const approxBytes = Math.floor((pdfBase64.length * 3) / 4);
    if (approxBytes > MAX_PDF_BYTES) {
      throw new HttpsError("invalid-argument", "El PDF supera el límite máximo permitido de 12 MB.");
    }

    const apiKey = (geminiApiKey.value() || "").trim();
    if (!apiKey) {
      throw new HttpsError("failed-precondition", "El secreto GEMINI_API_KEY no está configurado en Cloud Functions.");
    }

    let lastError = null;
    for (const model of GEMINI_MODELS) {
      try {
        const response = await fetch(`${GEMINI_ENDPOINT_BASE}/${model}:generateContent?key=${apiKey}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { inlineData: { mimeType: "application/pdf", data: pdfBase64 } },
                  { text: EXTRACTION_PROMPT },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.0,
              responseMimeType: "application/json",
            },
          }),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          throw new Error(errJson?.error?.message || `HTTP ${response.status} en ${model}`);
        }

        const payload = await response.json();
        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) throw new Error("Respuesta vacía del modelo Gemini.");

        const cleanJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
        const extracted = JSON.parse(cleanJson);
        return { extracted, modelUsed: model, fileName: fileName || "certificado.pdf" };
      } catch (err) {
        console.warn(`[analyzeMetrologyCertificate] Falló ${model}:`, err.message);
        lastError = err;
      }
    }

    throw new HttpsError(
      "internal",
      `No se pudo extraer el certificado con Gemini: ${lastError?.message || "Error desconocido"}`
    );
  }
);

exports.provisionErpUser = onCall({ region: "us-central1" }, async (request) => {
  const caller = await resolveCallerContext(db, request.auth);
  const {
    uid: requestedUid,
    email,
    password,
    nombre,
    rol,
    tenantId,
    activo = true,
    fechaExpiracionAcceso = null,
    competenciasMagnitudes = [],
    planta = null,
    seccion = null,
  } = request.data || {};

  if (!rol || !tenantId || !ALLOWED_ROLES.has(rol)) {
    throw new HttpsError("invalid-argument", "rol válido y tenantId son obligatorios.");
  }
  if (MJM_INTERNAL_ROLES.has(rol) && tenantId !== MJM_INTERNAL_TENANT_ID) {
    throw new HttpsError("invalid-argument", "Los roles internos mjm_* pertenecen exclusivamente a mjm-interno.");
  }

  const auth = getAuth();
  let targetCurrentRole = null;
  if (requestedUid) {
    const existingSnap = await db.collection("usuarios").doc(requestedUid).get();
    const existingData = existingSnap.exists ? existingSnap.data() || {} : {};
    let existingClaims = {};
    try {
      const existingAuth = await auth.getUser(requestedUid);
      existingClaims = existingAuth.customClaims || {};
    } catch (err) {
      if (err?.code !== "auth/user-not-found") {
        console.warn("[provisionErpUser] Aviso consultando Auth:", err?.message || err);
      }
    }
    const existingTenantId = existingData.tenantId || existingClaims.tenantId || null;
    targetCurrentRole =
      existingData.rol || existingClaims.rol || (existingClaims.isSuperAdmin ? "superadmin" : null);
    if (!caller.isSuperAdmin && existingTenantId && existingTenantId !== MJM_INTERNAL_TENANT_ID) {
      throw new HttpsError("permission-denied", "No puedes editar usuarios externos.");
    }
  }

  assertRoleHierarchy({ caller, targetRole: rol, targetTenantId: tenantId, targetCurrentRole });

  let targetUid = requestedUid || null;
  let userEmail = String(email || "").trim().toLowerCase();

  if (!targetUid) {
    if (!userEmail || !password || String(password).length < 6) {
      throw new HttpsError("invalid-argument", "Email válido y contraseña (>= 6 caracteres) requeridos.");
    }
    try {
      const created = await auth.createUser({
        email: userEmail,
        password: String(password),
        displayName: String(nombre || userEmail),
        disabled: activo === false,
      });
      targetUid = created.uid;
    } catch (err) {
      if (err?.code === "auth/email-already-exists") {
        const existingAuth = await auth.getUserByEmail(userEmail);
        targetUid = existingAuth.uid;
        const existingSnap = await db.collection("usuarios").doc(targetUid).get();
        const existingData = existingSnap.exists ? existingSnap.data() || {} : {};
        const existingClaims = existingAuth.customClaims || {};
        const existingTenantId = existingData.tenantId || existingClaims.tenantId || null;
        const existingRole =
          existingData.rol || existingClaims.rol || (existingClaims.isSuperAdmin ? "superadmin" : null);
        if (!caller.isSuperAdmin && existingTenantId && existingTenantId !== MJM_INTERNAL_TENANT_ID) {
          throw new HttpsError("permission-denied", "El correo ya pertenece a un usuario de otro tenant.");
        }
        assertRoleHierarchy({
          caller,
          targetRole: rol,
          targetTenantId: existingTenantId || tenantId,
          targetCurrentRole: existingRole,
        });
      } else {
        throw new HttpsError("internal", err?.message || "No se pudo crear el usuario en Auth.");
      }
    }
  } else {
    const existingAuth = await auth.getUser(targetUid);
    userEmail = userEmail || existingAuth.email || "";
    await auth.updateUser(targetUid, {
      ...(nombre ? { displayName: String(nombre) } : {}),
      disabled: activo === false,
    });
  }

  const isSuperAdmin = rol === "superadmin";
  await auth.setCustomUserClaims(targetUid, {
    tenantId,
    rol,
    isSuperAdmin,
    activo: activo !== false,
  });

  const expEpochMs = typeof fechaExpiracionAcceso === "number" && Number.isFinite(fechaExpiracionAcceso)
    ? Math.round(fechaExpiracionAcceso)
    : null;

  const profilePayload = {
    email: userEmail,
    nombre: String(nombre || userEmail),
    rol,
    tenantId,
    isSuperAdmin,
    activo: activo !== false,
    fechaExpiracionAcceso: expEpochMs,
    competenciasMagnitudes: Array.isArray(competenciasMagnitudes) ? competenciasMagnitudes : [],
    ...(planta ? { planta: String(planta) } : {}),
    ...(seccion ? { seccion: String(seccion) } : {}),
    updatedAt: new Date().toISOString(),
    updatedByUid: caller.uid,
  };

  await db.collection("usuarios").doc(targetUid).set(profilePayload, { merge: true });
  return { uid: targetUid, ...profilePayload };
});

exports.revokeUserSession = onCall({ region: "us-central1" }, async (request) => {
  const caller = await resolveCallerContext(db, request.auth);
  const { targetUid } = request.data || {};
  if (!targetUid || typeof targetUid !== "string") {
    throw new HttpsError("invalid-argument", "targetUid es obligatorio.");
  }
  if (targetUid === caller.uid) {
    throw new HttpsError("failed-precondition", "No puedes revocar tu propia sesión.");
  }

  const auth = getAuth();
  const targetSnap = await db.collection("usuarios").doc(targetUid).get();
  const targetData = targetSnap.exists ? targetSnap.data() || {} : {};
  let targetClaims = {};
  try {
    const targetAuth = await auth.getUser(targetUid);
    targetClaims = targetAuth.customClaims || {};
  } catch (err) {
    throw new HttpsError("not-found", "El usuario objetivo no existe en Auth.");
  }
  const targetTenantId = targetData.tenantId || targetClaims.tenantId || null;
  const targetCurrentRole =
    targetData.rol || targetClaims.rol || (targetClaims.isSuperAdmin ? "superadmin" : null);
  if (!caller.isSuperAdmin) {
    if (!targetTenantId || targetTenantId !== MJM_INTERNAL_TENANT_ID) {
      throw new HttpsError("permission-denied", "No puedes revocar usuarios sin tenant interno verificado.");
    }
    if (!targetCurrentRole) {
      throw new HttpsError("permission-denied", "No puedes revocar una cuenta sin rol verificado.");
    }
  }
  assertRoleHierarchy({
    caller,
    targetRole: "revocado",
    targetTenantId: targetTenantId || MJM_INTERNAL_TENANT_ID,
    targetCurrentRole,
  });

  await auth.setCustomUserClaims(targetUid, {
    tenantId: targetTenantId || MJM_INTERNAL_TENANT_ID,
    rol: "revocado",
    isSuperAdmin: false,
    activo: false,
  });
  await auth.revokeRefreshTokens(targetUid);
  await db.collection("usuarios").doc(targetUid).set(
    {
      activo: false,
      rol: "revocado",
      isSuperAdmin: false,
      revokedAt: new Date().toISOString(),
      revokedByUid: caller.uid,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return { ok: true, targetUid };
});

exports.createShadowTenant = onCall({ region: "us-central1" }, async (request) => {
  const caller = await resolveCallerContext(db, request.auth);
  const autorizado =
    caller.isSuperAdmin ||
    (caller.tenantId === MJM_INTERNAL_TENANT_ID && ["mjm_gerente", "mjm_admin"].includes(caller.rol));
  if (!autorizado) {
    throw new HttpsError("permission-denied", "Solo SuperAdmin, Gerente o Admin MJM pueden crear Shadow Tenants.");
  }

  const { slug, nombreEmpresa, nit = "" } = request.data || {};
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{3,50}$/.test(cleanSlug) || RESERVED_TENANT_SLUGS.has(cleanSlug)) {
    throw new HttpsError("invalid-argument", "Slug de tenant inválido o reservado.");
  }
  const cleanName = String(nombreEmpresa || "").trim();
  if (!cleanName) {
    throw new HttpsError("invalid-argument", "nombreEmpresa es obligatorio.");
  }

  const nowIso = new Date().toISOString();
  const tenantDoc = {
    nombre_empresa: cleanName,
    nit: String(nit || "").trim(),
    color_institucional_principal: "#234c74",
    color_institucional_secundario: "#f7931b",
    suscripcion_activa: false,
    estadoSuscripcion: "gestion_interna_mjm",
    features: { erp_mjm: false },
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByUid: caller.uid,
  };

  try {
    await db.collection("tenants").doc(cleanSlug).create(tenantDoc);
  } catch (err) {
    if (err?.code === 6 || /ALREADY_EXISTS/i.test(String(err?.message))) {
      throw new HttpsError("already-exists", `El tenant '${cleanSlug}' ya existe.`);
    }
    throw new HttpsError("internal", err?.message || "No se pudo crear el Shadow Tenant.");
  }

  return { tenantId: cleanSlug, ...tenantDoc };
});

const MAX_ACCEPTANCE_BYTES = 7 * 1024 * 1024;
const ALLOWED_ACCEPTANCE_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

exports.getPublicOfferAndRecordEvent = onCall({ region: "us-central1" }, async (request) => {
  const { token, deviceFingerprintHash = "anon", tipoEvento = "apertura" } = request.data || {};
  const cleanToken = String(token || "").trim();
  if (!cleanToken || cleanToken.length < 16) {
    throw new HttpsError("invalid-argument", "Token de oferta inválido.");
  }

  const snap = await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_cotizaciones")
    .where("tokenPublicoOferta", "==", cleanToken)
    .limit(1)
    .get();

  if (snap.empty) {
    return { found: false, reason: "TOKEN_INVALIDO_O_REEMPLAZADO" };
  }

  const cotDoc = snap.docs[0];
  const d = cotDoc.data() || {};
  if (d.estado !== "enviada") {
    return { found: false, reason: "OFERTA_NO_DISPONIBLE" };
  }
  const expMs = d.fechaEnvio ? Date.parse(d.fechaEnvio) + (Number(d.validezDias) || 15) * 86400000 : Infinity;
  if (Number.isFinite(expMs) && Date.now() > expMs) {
    return { found: false, reason: "OFERTA_VENCIDA" };
  }

  const nowIso = new Date().toISOString();
  const safeEvento = tipoEvento === "descarga_pdf" ? "descarga_pdf" : "apertura";
  const safeFp = String(deviceFingerprintHash || "anon").slice(0, 64);

  const tenMinAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recentSnap = await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_oferta_eventos")
    .where("cotizacionId", "==", cotDoc.id)
    .where("deviceFingerprintHash", "==", safeFp)
    .where("tipoEvento", "==", safeEvento)
    .where("createdAt", ">=", tenMinAgoIso)
    .limit(1)
    .get();
  const skipRecord = !recentSnap.empty;

  if (!skipRecord) {
    await db
      .collection("tenants")
      .doc(MJM_INTERNAL_TENANT_ID)
      .collection("erp_oferta_eventos")
      .add({
        cotizacionId: cotDoc.id,
        tipoEvento: safeEvento,
        deviceFingerprintHash: safeFp,
        createdAt: nowIso,
      });

    await cotDoc.ref.update({
      ...(safeEvento === "descarga_pdf"
        ? { descargasPdfCount: FieldValue.increment(1) }
        : { aperturasCount: FieldValue.increment(1), ultimaAperturaAt: nowIso }),
    });
  }

  // Retornar ÚNICAMENTE Capa 2 comercial (NUNCA hojaCosteo, costoEstimadoCOP ni margenEstimadoPct)
  const publicItems = (Array.isArray(d.items) ? d.items : []).map((it) => ({
    id: it.id || "",
    lineaNegocio: it.lineaNegocio || "",
    descripcion: it.descripcion || "",
    unidad: it.unidad || "equipo",
    cantidad: Number(it.cantidad) || 0,
    precioUnitarioCOP: Number(it.precioUnitarioCOP) || 0,
    ivaItemPct: Number(it.ivaItemPct ?? 19),
  }));

  return {
    found: true,
    oferta: {
      id: cotDoc.id,
      consecutivo: d.consecutivo || "",
      versionActual: d.versionActual || 1,
      clienteNombre: d.clienteNombre || "",
      contacto: d.contacto || "",
      lineaPrincipal: d.lineaPrincipal || "",
      items: publicItems,
      subtotalCOP: Number(d.subtotalCOP) || 0,
      descuentoPct: Number(d.descuentoPct) || 0,
      valorDescuentoCOP: Number(d.valorDescuentoCOP) || 0,
      baseNetaCOP: Number(d.baseNetaCOP) || 0,
      ivaPct: Number(d.ivaPct ?? 19),
      ivaCOP: Number(d.ivaCOP) || 0,
      totalCOP: Number(d.totalCOP) || 0,
      validezDias: Number(d.validezDias) || 15,
      condicionesPago: d.condicionesPago || "contado",
      notas: d.notas || "",
      estado: d.estado || "enviada",
      fechaEnvio: d.fechaEnvio || null,
      aceptacionDocumentoUrl: d.aceptacionDocumentoUrl || null,
    },
  };
});

exports.uploadPublicQuoteAcceptance = onCall({ region: "us-central1" }, async (request) => {
  const {
    token,
    nombreFirmante = "",
    ordenCompraNum = "",
    archivoBase64,
    archivoNombre = "aceptacion.pdf",
    contentType = "application/pdf",
  } = request.data || {};

  const cleanToken = String(token || "").trim();
  if (!cleanToken || cleanToken.length < 16) {
    throw new HttpsError("invalid-argument", "Token de oferta inválido.");
  }
  if (!ALLOWED_ACCEPTANCE_MIME.has(contentType)) {
    throw new HttpsError("invalid-argument", "Formato permitido: PDF, JPEG, PNG o WEBP.");
  }
  if (!archivoBase64 || typeof archivoBase64 !== "string") {
    throw new HttpsError("invalid-argument", "Archivo de aceptación requerido.");
  }

  const buffer = Buffer.from(archivoBase64, "base64");
  if (!buffer.length || buffer.length > MAX_ACCEPTANCE_BYTES) {
    throw new HttpsError("invalid-argument", "El archivo excede el máximo de 7 MB.");
  }

  const snap = await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_cotizaciones")
    .where("tokenPublicoOferta", "==", cleanToken)
    .limit(1)
    .get();

  if (snap.empty) {
    throw new HttpsError("not-found", "Oferta no encontrada o versión reemplazada.");
  }

  const cotDoc = snap.docs[0];
  const d = cotDoc.data() || {};
  if (d.estado !== "enviada") {
    throw new HttpsError("failed-precondition", "La oferta no está en estado enviada.");
  }
  const expMs = d.fechaEnvio ? Date.parse(d.fechaEnvio) + (Number(d.validezDias) || 15) * 86400000 : Infinity;
  if (Number.isFinite(expMs) && Date.now() > expMs) {
    throw new HttpsError("failed-precondition", "La oferta ha vencido.");
  }

  const safeName = String(archivoNombre || "aceptacion.pdf")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);
  const storagePath = `tenants/${MJM_INTERNAL_TENANT_ID}/erp/aceptaciones/${cotDoc.id}/${Date.now()}_${safeName}`;
  const downloadToken = randomUUID();
  const bucket = getStorage().bucket();
  await bucket.file(storagePath).save(buffer, {
    contentType,
    metadata: {
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
  });

  const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${downloadToken}`;
  const nowIso = new Date().toISOString();

  await cotDoc.ref.update({
    aceptacionDocumentoUrl: downloadUrl,
    aceptacionNombreFirmante: String(nombreFirmante || "").trim(),
    aceptacionOrdenCompraNum: String(ordenCompraNum || "").trim(),
    aceptacionCargadaAt: nowIso,
    updatedAt: nowIso,
  });

  await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_oferta_eventos")
    .add({
      cotizacionId: cotDoc.id,
      tipoEvento: "aceptacion_oc",
      deviceFingerprintHash: "public_upload",
      createdAt: nowIso,
    });

  return { ok: true, aceptacionDocumentoUrl: downloadUrl };
});

exports.getPublicOsStatus = onCall({ region: "us-central1" }, async (request) => {
  const cleanToken = String(request.data?.token || "").trim();
  if (!cleanToken || cleanToken.length < 16) {
    throw new HttpsError("invalid-argument", "Token de seguimiento inválido.");
  }

  const snap = await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_ordenes_servicio")
    .where("tokenPublicoEstado", "==", cleanToken)
    .limit(1)
    .get();

  if (snap.empty) {
    return { found: false };
  }

  const osDoc = snap.docs[0];
  const os = osDoc.data() || {};
  const pagoOk = !os.requierePagoPrevioEntrega || os.estadoPago === "pagado_total";
  const liberada = ["5_liberada", "6_entregada_cerrada"].includes(os.estado);
  const puedeDescargar = pagoOk && liberada;

  const eqSnap = await db
    .collection("tenants")
    .doc(MJM_INTERNAL_TENANT_ID)
    .collection("erp_equipos_os")
    .where("osId", "==", osDoc.id)
    .get();

  const equipos = eqSnap.docs.map((d) => {
    const e = d.data() || {};
    return {
      id: d.id,
      equipo: e.equipo || "",
      marca: e.marca || "",
      modelo: e.modelo || "",
      serial: e.serial || "",
      estadoEquipo: e.estadoEquipo || "",
      certificadoUrl: puedeDescargar ? e.certificadoUrl || null : null,
    };
  });

  return {
    found: true,
    os: {
      consecutivoOS: os.consecutivoOS || "",
      clienteNombre: os.clienteNombre || "",
      lineaNegocio: os.lineaNegocio || "",
      estado: os.estado || "",
      fechaCompromiso: os.fechaCompromiso || "",
      requierePagoPrevioEntrega: Boolean(os.requierePagoPrevioEntrega),
      estadoPago: os.estadoPago || "pendiente",
      puedeDescargar,
      equipos,
    },
  };
});

exports.syncCertificateToClientTenant = onDocumentUpdated(
  {
    document: "tenants/mjm-interno/erp_ordenes_servicio/{osId}",
    region: "us-central1",
  },
  async (event) => {
    const before = event.data?.before?.data() || {};
    const after = event.data?.after?.data() || {};
    const osId = event.params.osId;

    const clientTenantId = after.clientTenantId;
    if (!clientTenantId) return;

    const pagoHabilitado = !after.requierePagoPrevioEntrega || after.estadoPago === "pagado_total";
    const liberadaAhora = before.estado !== "5_liberada" && after.estado === "5_liberada";
    const pagadaTrasLiberacion =
      ["5_liberada", "6_entregada_cerrada"].includes(after.estado) &&
      before.estadoPago !== "pagado_total" &&
      after.estadoPago === "pagado_total";

    if ((!liberadaAhora && !pagadaTrasLiberacion) || !pagoHabilitado) return;

    const eqSnap = await db
      .collection("tenants")
      .doc(MJM_INTERNAL_TENANT_ID)
      .collection("erp_equipos_os")
      .where("osId", "==", osId)
      .get();

    const bucket = getStorage().bucket();
    const nowIso = new Date().toISOString();

    for (const eqDoc of eqSnap.docs) {
      const eq = eqDoc.data() || {};
      if (!eq.instrumentId || !eq.certificadoStoragePath) continue;

      const fechaCert = String(eq.fechaCertificado || after.fechaLiberacion || nowIso).slice(0, 10);
      const syncKey = `${osId}_${eqDoc.id}_${fechaCert}`;
      if (eq.lastSyncKey === syncKey) continue;

      const destPath = `certificates/${clientTenantId}/${eq.instrumentId}/${fechaCert}.pdf`;
      const downloadToken = randomUUID();
      await bucket.file(eq.certificadoStoragePath).copy(bucket.file(destPath));
      await bucket.file(destPath).setMetadata({
        contentType: "application/pdf",
        metadata: { firebaseStorageDownloadTokens: downloadToken },
      });
      const httpsUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(destPath)}?alt=media&token=${downloadToken}`;

      const instRef = db
        .collection("tenants")
        .doc(clientTenantId)
        .collection("inventario_metrologico")
        .doc(eq.instrumentId);
      const actRef = db.collection("activities").doc(`sync_${clientTenantId}_${eq.instrumentId}`);

      await db.runTransaction(async (tx) => {
        const freshEqSnap = await tx.get(eqDoc.ref);
        if (!freshEqSnap.exists) return;
        const freshEq = freshEqSnap.data() || {};
        if (freshEq.lastSyncKey === syncKey) return;

        const instSnap = await tx.get(instRef);
        if (instSnap.exists) {
          const inst = instSnap.data() || {};
          const freq = Number(inst.rutinas?.calibracion_frecuencia) || 12;
          const nextDate = calculateNextRoutineDate(fechaCert, freq);
          const histEntry = {
            fecha: fechaCert,
            tipo: "Calibración",
            resultado: eq.resultadoConformidad || "Conforme",
            certificado_url: httpsUrl,
            origen: `MJM ${after.consecutivoOS || osId}`,
          };

          tx.update(instRef, {
            certificado_url: httpsUrl,
            lastStatus: eq.resultadoConformidad || "Conforme",
            estado: "Activo",
            "rutinas.calibracion_fecha_inicial": fechaCert,
            historial: FieldValue.arrayUnion(histEntry),
            updatedAt: nowIso,
          });

          if (nextDate) {
            tx.set(
              actRef,
              {
                tenantId: clientTenantId,
                instrumentId: eq.instrumentId,
                tipo: "Calibración",
                fechaProgramada: nextDate,
                estado: "todo",
                updatedAt: nowIso,
              },
              { merge: true }
            );
          }
        }

        tx.update(eqDoc.ref, {
          certificadoUrl: httpsUrl,
          lastSyncKey: syncKey,
          syncedToTenantAt: nowIso,
        });
      });
    }
  }
);

exports.scheduledPostventaDaily = onSchedule(
  {
    schedule: "every day 06:00",
    timeZone: "America/Bogota",
    region: "us-central1",
  },
  async () => {
    const now = new Date();
    const hoyIso = now.toISOString().slice(0, 10);
    const limiteIso = new Date(now.getTime() + 30 * 86400000).toISOString().slice(0, 10);
    const nowIso = now.toISOString();

    const actSnap = await db
      .collection("activities")
      .where("fechaProgramada", ">=", hoyIso)
      .where("fechaProgramada", "<=", limiteIso)
      .limit(200)
      .get();

    const cliSnap = await db
      .collection("tenants")
      .doc(MJM_INTERNAL_TENANT_ID)
      .collection("erp_clientes")
      .get();
    const clientesPorTenant = new Map();
    cliSnap.docs.forEach((d) => {
      const c = d.data() || {};
      if (c.clientTenantId) clientesPorTenant.set(c.clientTenantId, { id: d.id, ...c });
    });

    for (const aDoc of actSnap.docs) {
      const act = aDoc.data() || {};
      if (!act.tenantId || !act.instrumentId || !act.fechaProgramada) continue;
      const cliente = clientesPorTenant.get(act.tenantId);
      const opId = `postventa_${act.tenantId}_${act.instrumentId}_${act.fechaProgramada}`;
      const opRef = db
        .collection("tenants")
        .doc(MJM_INTERNAL_TENANT_ID)
        .collection("erp_oportunidades")
        .doc(opId);

      try {
        await opRef.create({
          clienteId: cliente?.id || act.tenantId,
          clienteNombre: cliente?.razonSocial || act.tenantId,
          lineaNegocio: "calibracion",
          origen: "aniversario_postventa",
          estado: "captada",
          responsableUid: "sistema_postventa",
          fechaProximaAccion: hoyIso,
          valorEstimadoCOP: 0,
          notas: `Renovación ${act.tipo || "Calibración"} programada para ${act.fechaProgramada}`,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } catch (err) {
        if (err?.code === 6 || /ALREADY_EXISTS/i.test(err?.message || "")) continue;
        throw err;
      }

      if (cliente && cliente.desactivarAvisoAutomatico !== true && cliente.email) {
        await db.collection("mail").add({
          tenantId: MJM_INTERNAL_TENANT_ID,
          to: [cliente.email],
          message: {
            subject: `Recordatorio de Renovación Metrológica (${act.fechaProgramada})`,
            text: `Estimado ${cliente.razonSocial}, su rutina de ${act.tipo || "Calibración"} vence el ${act.fechaProgramada}.`,
          },
          createdAt: nowIso,
        });
      }
    }
  }
);
