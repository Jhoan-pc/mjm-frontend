const { HttpsError } = require("firebase-functions/v2/https");

const MJM_INTERNAL_TENANT_ID = "mjm-interno";

const MJM_INTERNAL_ROLES = new Set([
  "mjm_gerente",
  "mjm_admin",
  "mjm_asistente",
  "mjm_apoyo",
  "mjm_contadora",
]);

const RESERVED_TENANT_SLUGS = new Set([
  "mjm-interno",
  "sandboxdemo",
  "sandbox-guest-001",
  "deltapruebas-sandbox",
  "armada-piloto",
]);

/**
 * Resuelve y valida el contexto del llamador contra usuarios/{uid} + Custom Claims.
 * @param {import('firebase-admin/firestore').Firestore} db
 * @param {import('firebase-functions/v2/https').CallableRequest['auth']} auth
 */
async function resolveCallerContext(db, auth) {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Autenticación requerida.");
  }
  const snap = await db.collection("usuarios").doc(auth.uid).get();
  const userData = snap.exists ? snap.data() || {} : {};
  const claims = auth.token || {};

  const activo = userData.activo !== false && claims.activo !== false;
  if (!activo) {
    throw new HttpsError("permission-denied", "Tu cuenta se encuentra desactivada.");
  }
  if (
    typeof userData.fechaExpiracionAcceso === "number" &&
    userData.fechaExpiracionAcceso < Date.now()
  ) {
    throw new HttpsError("permission-denied", "Tu acceso temporal ha expirado.");
  }

  const rol = userData.rol || claims.rol || "";
  const tenantId = userData.tenantId || claims.tenantId || "";
  const isSuperAdmin =
    rol === "superadmin" ||
    rol === "sys_admin" ||
    userData.isSuperAdmin === true ||
    claims.isSuperAdmin === true;

  return {
    uid: auth.uid,
    email: auth.token?.email || userData.email || "",
    rol,
    tenantId,
    isSuperAdmin,
    activo: true,
  };
}

/**
 * Impone jerarquía estricta:
 * - superadmin: cualquier rol/tenant
 * - mjm_gerente: solo mjm-interno, roles mjm_admin | mjm_asistente | mjm_apoyo | mjm_contadora
 * - mjm_admin: solo mjm-interno, roles mjm_asistente | mjm_apoyo | mjm_contadora (NUNCA mjm_gerente ni superadmin)
 */
function assertRoleHierarchy({ caller, targetRole, targetTenantId, targetCurrentRole = null }) {
  if (caller.isSuperAdmin) return;

  if (caller.tenantId !== MJM_INTERNAL_TENANT_ID) {
    throw new HttpsError("permission-denied", "Solo personal interno MJM puede gestionar accesos.");
  }
  if (targetTenantId && targetTenantId !== MJM_INTERNAL_TENANT_ID) {
    throw new HttpsError("permission-denied", "No puedes operar usuarios fuera de mjm-interno.");
  }
  if (targetRole === "superadmin" || targetRole === "sys_admin" || targetCurrentRole === "superadmin" || targetCurrentRole === "sys_admin") {
    throw new HttpsError("permission-denied", "Solo SuperAdmin puede modificar cuentas SuperAdmin.");
  }

  if (caller.rol === "mjm_gerente") {
    const allowed = new Set(["mjm_admin", "mjm_asistente", "mjm_apoyo", "mjm_contadora"]);
    if (targetCurrentRole && !allowed.has(targetCurrentRole) && targetCurrentRole !== "revocado") {
      throw new HttpsError("permission-denied", "Gerencia no puede modificar o revocar a otro Gerente ni a SuperAdmin.");
    }
    if (targetRole && !allowed.has(targetRole) && targetRole !== "revocado") {
      throw new HttpsError("permission-denied", "Rol destino no autorizado para Gerencia.");
    }
    return;
  }

  if (caller.rol === "mjm_admin") {
    const allowed = new Set(["mjm_asistente", "mjm_apoyo", "mjm_contadora"]);
    if (targetCurrentRole && !allowed.has(targetCurrentRole) && targetCurrentRole !== "revocado") {
      throw new HttpsError("permission-denied", "mjm_admin solo puede modificar o revocar roles operativos (asistente, apoyo, contadora).");
    }
    if (targetRole && !allowed.has(targetRole) && targetRole !== "revocado") {
      throw new HttpsError("permission-denied", "mjm_admin solo puede asignar roles operativos (asistente, apoyo, contadora).");
    }
    return;
  }

  throw new HttpsError("permission-denied", "Tu rol no tiene permisos para gestionar usuarios.");
}

module.exports = {
  MJM_INTERNAL_TENANT_ID,
  MJM_INTERNAL_ROLES,
  RESERVED_TENANT_SLUGS,
  resolveCallerContext,
  assertRoleHierarchy,
};
