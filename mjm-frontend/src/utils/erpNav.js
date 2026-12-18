/**
 * @fileoverview Helpers de navegación, breadcrumbs por ruta completa y badges RBAC para ERP MJM.
 * Mantiene DashboardLayout.jsx delgado (Thin UI).
 */

export const ERP_NAV_CONFIG = [
  { key: 'gerencia', label: 'Buzón Gerencia', path: '/dashboard/erp/gerencia', roles: ['mjm_gerente'], allowSuplente: true },
  { key: 'comercial', label: 'CRM & Comercial', path: '/dashboard/erp/comercial', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente'] },
  { key: 'cotizador', label: 'Cotizador ERP', path: '/dashboard/erp/cotizador', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'catalogo', label: 'Catálogo Padre->Hijo', path: '/dashboard/erp/catalogo', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'ordenes', label: 'Órdenes de Servicio', path: '/dashboard/erp/ordenes', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo', 'mjm_contadora'] },
  { key: 'laboratorio', label: 'Lab & Logística M4.1', path: '/dashboard/erp/laboratorio', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo'] },
  { key: 'liberacion', label: 'Liberación M5', path: '/dashboard/erp/liberacion', roles: ['mjm_gerente'], allowSuplente: true },
  { key: 'proyectos', label: 'Proyectos & Hitos', path: '/dashboard/erp/proyectos', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo'] },
  { key: 'tesoreria', label: 'Tesorería & Siigo', path: '/dashboard/erp/tesoreria', roles: ['mjm_gerente', 'mjm_admin', 'mjm_contadora'] },
  { key: 'gastos', label: 'Gastos de Campo', path: '/dashboard/erp/gastos', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo', 'mjm_contadora'] },
  { key: 'indicadores', label: 'KPIs & SGC (M9)', path: '/dashboard/erp/indicadores', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'cronograma-global', label: 'Cronograma Global', path: '/dashboard/erp/cronograma-global', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'simulador-aseguramiento', label: 'Simulador 5 Años', path: '/dashboard/erp/simulador-aseguramiento', roles: ['mjm_gerente', 'mjm_admin'] },
];

const EXACT_BREADCRUMBS = {
  '/dashboard': 'Tablero General',
  '/dashboard/inventario': 'Inventario de Activos',
  '/dashboard/calendario': 'Cronograma de Calibración',
  '/dashboard/kanban': 'Gestión Operativa',
  '/dashboard/ia-lab': 'Confirmación Metrológica (ISO 10012)',
  '/dashboard/aseguramiento': 'Comprobación Metrológica en Planta',
  '/dashboard/panol': 'Pañol & Préstamos',
  '/dashboard/bi-comando': 'BI Ejecutivo de Comando',
  '/dashboard/cotizador': 'Cotizador SaaS',
  '/dashboard/solicitudes': 'Solicitudes Chatbot',
  '/dashboard/settings': 'Ajustes del Sistema',
  '/dashboard/erp/gerencia': 'ERP · Buzón Gerencia (M0)',
  '/dashboard/erp/comercial': 'ERP · CRM & Comercial (M1)',
  '/dashboard/erp/cotizador': 'ERP · Costeo & Cotizador (M2)',
  '/dashboard/erp/catalogo': 'ERP · Catálogo Padre->Hijo',
  '/dashboard/erp/ordenes': 'ERP · Órdenes de Servicio (M3)',
  '/dashboard/erp/laboratorio': 'ERP · Lab & Logística (M4/M4.1)',
  '/dashboard/erp/liberacion': 'ERP · Liberación Técnica (M5)',
  '/dashboard/erp/proyectos': 'ERP · Proyectos por Hitos (M6)',
  '/dashboard/erp/tesoreria': 'ERP · Tesorería & Siigo (M7)',
  '/dashboard/erp/gastos': 'ERP · Gastos de Campo (M7.3)',
  '/dashboard/erp/indicadores': 'ERP · KPIs & SGC (M9)',
  '/dashboard/erp/cronograma-global': 'ERP · Cronograma Global (M8)',
  '/dashboard/erp/simulador-aseguramiento': 'ERP · Simulador 5 Años (M8)',
};

export function getBreadcrumbLabel(pathname = '') {
  if (EXACT_BREADCRUMBS[pathname]) return EXACT_BREADCRUMBS[pathname];
  if (pathname.startsWith('/dashboard/inventario/')) return 'Hoja de Vida de Instrumento';
  return 'Tablero General';
}

export function getDefaultLandingRoute(user, isSuperAdmin = false) {
  if (isSuperAdmin) return '/dashboard';
  const rol = user?.rol;
  if (rol === 'mjm_gerente') return '/dashboard/erp/gerencia';
  if (rol === 'mjm_admin') return '/dashboard/erp/ordenes';
  if (rol === 'mjm_asistente') return '/dashboard/erp/comercial';
  if (rol === 'mjm_apoyo') return '/dashboard/erp/laboratorio';
  if (rol === 'mjm_contadora') return '/dashboard/erp/tesoreria';
  return '/dashboard';
}

export function getErpNavItems({ rol, isSuperAdmin = false, isSuplenteGerenteActivo = false }) {
  return ERP_NAV_CONFIG.filter((item) => {
    if (isSuperAdmin) return true;
    if (item.roles.includes(rol)) return true;
    if (item.allowSuplente && rol === 'mjm_admin' && isSuplenteGerenteActivo) return true;
    return false;
  });
}

const ROLE_BADGES = {
  mjm_gerente: { label: 'Gerente MJM', cls: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' },
  mjm_admin: { label: 'Admin MJM', cls: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30' },
  mjm_asistente: { label: 'Asistente MJM', cls: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30' },
  mjm_apoyo: { label: 'Apoyo Lab MJM', cls: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30' },
  mjm_contadora: { label: 'Contadora MJM', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
};

export function getRoleBadgeInfo(rol) {
  return ROLE_BADGES[rol] || null;
}
